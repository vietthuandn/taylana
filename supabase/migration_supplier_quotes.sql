-- Báo giá nhà cung cấp: admin tạo form (danh sách món), gửi link /bao-gia/<token> cho từng nhà cung cấp.
-- Bảng: CHỈ admin đọc / ghi (RLS). Nhà cung cấp (không đăng nhập) chỉ xem / điền giá qua 2 hàm bên dưới, theo đúng token.
create table if not exists public.supplier_quotes (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  title text not null default '',
  supplier text not null default '',
  note text not null default '',
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.supplier_quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.supplier_quotes(id) on delete cascade,
  sort int not null default 0,
  name text not null default '',
  image_url text,
  qty numeric not null default 1,
  unit text not null default 'Chiếc',
  price_vnd numeric,
  ship_vnd numeric,
  supplier_note text not null default ''
);
create index if not exists supplier_quote_items_quote on public.supplier_quote_items(quote_id, sort);

alter table public.supplier_quotes enable row level security;
alter table public.supplier_quote_items enable row level security;
drop policy if exists "supplier_quotes admin all" on public.supplier_quotes;
create policy "supplier_quotes admin all" on public.supplier_quotes for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "supplier_quote_items admin all" on public.supplier_quote_items;
create policy "supplier_quote_items admin all" on public.supplier_quote_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Nhà cung cấp xem form theo token
create or replace function public.get_supplier_quote(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', q.title, 'supplier', q.supplier, 'note', q.note, 'submitted_at', q.submitted_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', i.id, 'name', i.name, 'image_url', i.image_url, 'qty', i.qty, 'unit', i.unit,
      'price_vnd', i.price_vnd, 'ship_vnd', i.ship_vnd, 'supplier_note', i.supplier_note) order by i.sort, i.name)
      from public.supplier_quote_items i where i.quote_id = q.id), '[]'::jsonb))
  from public.supplier_quotes q where q.token = p_token and length(p_token) >= 20;
$$;

-- Nhà cung cấp gửi giá (chỉ sửa được giá / phí vận chuyển / ghi chú của các món trong đúng form này)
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
    where id = (r->>'id')::uuid and quote_id = qid;
  end loop;
  update public.supplier_quotes set submitted_at = now(), updated_at = now() where id = qid;
  return true;
end $$;

revoke all on function public.get_supplier_quote(text) from public;
revoke all on function public.submit_supplier_quote(text, jsonb) from public;
grant execute on function public.get_supplier_quote(text) to anon, authenticated;
grant execute on function public.submit_supplier_quote(text, jsonb) to anon, authenticated;
