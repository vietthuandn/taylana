-- Danh sách "Cần mua" + chốt báo giá. Chạy SAU migration_supplier_quotes.sql.
-- Form báo giá chọn món từ danh sách cần mua. Chốt 1 món ở 1 form → món rời danh sách cần mua và tự xoá khỏi các form khác.
create table if not exists public.supplier_needs (
  id uuid primary key default gen_random_uuid(),
  sort int not null default 0,
  name text not null default '',
  image_url text,
  qty numeric not null default 1,
  unit text not null default 'Chiếc',
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.supplier_needs enable row level security;
drop policy if exists "supplier_needs admin all" on public.supplier_needs;
create policy "supplier_needs admin all" on public.supplier_needs for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.supplier_quote_items add column if not exists need_id uuid references public.supplier_needs(id) on delete set null;
alter table public.supplier_quote_items add column if not exists chosen_at timestamptz;
create index if not exists supplier_quote_items_need on public.supplier_quote_items(need_id);

-- Chốt 1 món: đánh dấu đã chốt, đóng món trong danh sách cần mua, xoá món đó khỏi các form khác
create or replace function public.choose_supplier_item(p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
declare n uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select need_id into n from public.supplier_quote_items where id = p_item;
  update public.supplier_quote_items set chosen_at = now() where id = p_item;
  if n is not null then
    delete from public.supplier_quote_items where need_id = n and id <> p_item;
    update public.supplier_needs set closed_at = now() where id = n;
  end if;
end $$;

-- Bỏ chốt (lỡ tay): món quay lại danh sách cần mua (các form khác đã bị xoá món thì phải chọn lại)
create or replace function public.unchoose_supplier_item(p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
declare n uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select need_id into n from public.supplier_quote_items where id = p_item;
  update public.supplier_quote_items set chosen_at = null where id = p_item;
  if n is not null then update public.supplier_needs set closed_at = null where id = n; end if;
end $$;

revoke all on function public.choose_supplier_item(uuid) from public;
revoke all on function public.unchoose_supplier_item(uuid) from public;
grant execute on function public.choose_supplier_item(uuid) to authenticated;
grant execute on function public.unchoose_supplier_item(uuid) to authenticated;

-- Nhà cung cấp gửi giá: món đã chốt thì không sửa nữa
create or replace function public.submit_supplier_quote(p_token text, p_items jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare qid uuid; r jsonb;
begin
  select id into qid from public.supplier_quotes where token = p_token and length(p_token) >= 20;
  if qid is null then return false; end if;
  for r in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    update public.supplier_quote_items set
      price_vnd = case when nullif(r->>'price_vnd', '') is null then null else greatest(0, (r->>'price_vnd')::numeric) end,
      ship_vnd  = case when nullif(r->>'ship_vnd', '')  is null then null else greatest(0, (r->>'ship_vnd')::numeric) end,
      supplier_note = left(coalesce(r->>'supplier_note', ''), 1000)
    where id = (r->>'id')::uuid and quote_id = qid and chosen_at is null;
  end loop;
  update public.supplier_quotes set submitted_at = now(), updated_at = now() where id = qid;
  return true;
end $$;
revoke all on function public.submit_supplier_quote(text, jsonb) from public;
grant execute on function public.submit_supplier_quote(text, jsonb) to anon, authenticated;

-- Nhà cung cấp xem form: kèm trạng thái đã chốt
create or replace function public.get_supplier_quote(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', q.title, 'supplier', q.supplier, 'note', q.note, 'submitted_at', q.submitted_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', i.id, 'name', i.name, 'image_url', i.image_url, 'qty', i.qty, 'unit', i.unit,
      'price_vnd', i.price_vnd, 'ship_vnd', i.ship_vnd, 'supplier_note', i.supplier_note, 'chosen_at', i.chosen_at) order by i.sort, i.name)
      from public.supplier_quote_items i where i.quote_id = q.id), '[]'::jsonb))
  from public.supplier_quotes q where q.token = p_token and length(p_token) >= 20;
$$;
grant execute on function public.get_supplier_quote(text) to anon, authenticated;
