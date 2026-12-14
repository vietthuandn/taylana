"use client";
/* Báo giá nhà cung cấp (chỉ admin): mỗi form = 1 danh sách món gửi cho 1 nhà cung cấp qua link /bao-gia/<token>.
   Nhà cung cấp điền đơn giá + phí vận chuyển (VND, đã gồm chi phí về đến VN). Nhân bản form → gửi bên khác báo giá cùng danh sách. */
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, Copy, CopyPlus, ExternalLink, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadPublicImage, shrinkImage } from "@/lib/upload";
import { UNITS, lineTotal, quoteLink, quoteTotal, vnd, type Quote, type QuoteItem } from "@/lib/supplierQuote";
import { Badge, Button, Card, EmptyState, Field, Input, Message, Select, Textarea, confirmDialog, toast } from "@/components/admin/ui";

type Row = QuoteItem & { quote_id?: string };
const MISSING = "Chưa có bảng báo giá — hãy chạy file supabase/migration_supplier_quotes.sql trên Supabase.";
const errText = (m: string) => (/supplier_quote|relation|schema cache|does not exist/.test(m) ? MISSING : m);
const newId = () => crypto.randomUUID();
const dt = (s: string) => new Date(s).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); toast("Đã copy link"); } catch { prompt("Copy link:", t); }
}

export function BaoGia() {
  const [list, setList] = useState<(Quote & { items: Row[] })[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = createClient();
    const { data, error } = await sb.from("supplier_quotes").select("*, items:supplier_quote_items(*)").order("created_at", { ascending: false });
    if (error) { setErr(errText(error.message)); setList([]); return; }
    setErr("");
    setList((data ?? []).map((q) => ({ ...q, items: [...(q.items as Row[])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)) })) as (Quote & { items: Row[] })[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    const { data, error } = await createClient().from("supplier_quotes").insert({ title: "Form báo giá mới" }).select("id").single();
    if (error) return setErr(errText(error.message));
    await load(); setOpen(data.id);
  };
  // Nhân bản: cùng danh sách món (tên, ảnh, số lượng, unit) — không chép giá nhà cung cấp đã điền, link mới
  const duplicate = async (q: Quote & { items: Row[] }) => {
    const sb = createClient();
    const { data, error } = await sb.from("supplier_quotes").insert({ title: q.title, supplier: "", note: q.note }).select("id").single();
    if (error) return setErr(errText(error.message));
    if (q.items.length) {
      const { error: e2 } = await sb.from("supplier_quote_items").insert(q.items.map((i, k) => ({ quote_id: data.id, sort: k, name: i.name, image_url: i.image_url, qty: i.qty, unit: i.unit })));
      if (e2) return setErr(errText(e2.message));
    }
    toast("Đã nhân bản — nhập tên nhà cung cấp mới");
    await load(); setOpen(data.id);
  };
  const remove = async (q: Quote) => {
    if (!(await confirmDialog(`Xoá form "${q.title || "không tên"}"${q.supplier ? ` (${q.supplier})` : ""}? Link gửi nhà cung cấp sẽ không mở được nữa.`))) return;
    const { error } = await createClient().from("supplier_quotes").delete().eq("id", q.id);
    if (error) return setErr(errText(error.message));
    if (open === q.id) setOpen(null);
    load();
  };

  const cur = list?.find((q) => q.id === open);
  if (cur) return <Editor key={cur.id} q={cur} back={() => { setOpen(null); load(); }} reload={load} duplicate={() => duplicate(cur)} remove={() => remove(cur)} />;

  return (
    <div className="space-y-4">
      {err && <Message msg={{ type: "err", text: err }} />}
      <div className="flex justify-end"><Button icon={<Plus size={16} />} onClick={create}>Tạo form báo giá</Button></div>
      {!list ? <p className="text-[13px] text-[#71717a]">Đang tải...</p> : !list.length ? <EmptyState>Chưa có form nào. Bấm “Tạo form báo giá”, thêm các món cần mua rồi gửi link cho nhà cung cấp.</EmptyState> : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((q) => (
            <Card key={q.id} padded>
              <button type="button" className="block w-full text-left" onClick={() => setOpen(q.id)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-[#18181b]">{q.title || "Không tên"}</p>
                    <p className="truncate text-[13px] text-[#52525b]">{q.supplier || <span className="text-[#a1a1aa]">Chưa ghi nhà cung cấp</span>}</p>
                  </div>
                  {q.submitted_at ? <Badge tone="green">Đã báo giá</Badge> : <Badge>Chờ báo giá</Badge>}
                </div>
                <p className="mt-2 text-[13px] text-[#71717a]">{q.items.length} món · Tổng: <b className="text-[#18181b]">{vnd(quoteTotal(q.items))}</b>{q.submitted_at ? ` · gửi lúc ${dt(q.submitted_at)}` : ""}</p>
              </button>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={<Copy size={14} />} onClick={() => copyText(quoteLink(q.token))}>Copy link</Button>
                <Button size="sm" variant="secondary" icon={<CopyPlus size={14} />} onClick={() => duplicate(q)}>Nhân bản</Button>
                <Button size="sm" variant="secondary" icon={<Trash2 size={14} />} onClick={() => remove(q)}>Xoá</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Editor({ q, back, reload, duplicate, remove }: { q: Quote & { items: Row[] }; back: () => void; reload: () => Promise<void>; duplicate: () => void; remove: () => void }) {
  const [title, setTitle] = useState(q.title);
  const [supplier, setSupplier] = useState(q.supplier);
  const [note, setNote] = useState(q.note);
  const [items, setItems] = useState<Row[]>(q.items);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [busyImg, setBusyImg] = useState<string | null>(null);

  const patch = (id: string, p: Partial<Row>) => { setItems((a) => a.map((i) => (i.id === id ? { ...i, ...p } : i))); setDirty(true); };
  const add = () => { setItems((a) => [...a, { id: newId(), name: "", image_url: null, qty: 1, unit: UNITS[0], price_vnd: null, ship_vnd: null }]); setDirty(true); };
  const move = (k: number, d: number) => { setItems((a) => { const b = [...a]; [b[k], b[k + d]] = [b[k + d], b[k]]; return b; }); setDirty(true); };
  const del = (id: string) => { setItems((a) => a.filter((i) => i.id !== id)); setDirty(true); };
  const pick = async (id: string, f: File | undefined) => {
    if (!f) return;
    setBusyImg(id); setErr("");
    try { patch(id, { image_url: await uploadPublicImage(await shrinkImage(f, 1600), "bao-gia") }); }
    catch (e) { setErr(e instanceof Error ? e.message : "Lỗi tải ảnh"); }
    setBusyImg(null);
  };

  const save = async () => {
    setSaving(true); setErr("");
    try {
      const sb = createClient();
      const r1 = await sb.from("supplier_quotes").update({ title: title.trim(), supplier: supplier.trim(), note: note.trim(), updated_at: new Date().toISOString() }).eq("id", q.id);
      if (r1.error) throw new Error(r1.error.message);
      const keep = new Set(items.map((i) => i.id));
      const gone = q.items.filter((i) => !keep.has(i.id)).map((i) => i.id);
      if (gone.length) { const r = await sb.from("supplier_quote_items").delete().in("id", gone); if (r.error) throw new Error(r.error.message); }
      if (items.length) {
        const r = await sb.from("supplier_quote_items").upsert(items.map((i, k) => ({ id: i.id, quote_id: q.id, sort: k, name: i.name.trim(), image_url: i.image_url, qty: Number(i.qty) || 0, unit: i.unit, price_vnd: i.price_vnd, ship_vnd: i.ship_vnd, supplier_note: i.supplier_note ?? "" })));
        if (r.error) throw new Error(r.error.message);
      }
      setDirty(false); toast("Đã lưu"); await reload();
    } catch (e) { setErr(errText(e instanceof Error ? e.message : String(e))); }
    setSaving(false);
  };
  const leave = async () => { if (dirty && !(await confirmDialog("Bỏ các thay đổi chưa lưu?", { ok: "Bỏ thay đổi" }))) return; back(); };
  const link = quoteLink(q.token);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" icon={<ChevronLeft size={16} />} onClick={leave}>Danh sách</Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={<Copy size={14} />} onClick={() => copyText(link)}>Copy link gửi nhà cung cấp</Button>
          <Button size="sm" variant="secondary" icon={<ExternalLink size={14} />} href={`/bao-gia/${q.token}`}>Xem như nhà cung cấp</Button>
          <Button size="sm" variant="secondary" icon={<CopyPlus size={14} />} onClick={duplicate} disabled={dirty} title={dirty ? "Lưu trước khi nhân bản" : ""}>Nhân bản</Button>
          <Button size="sm" variant="secondary" icon={<Trash2 size={14} />} onClick={remove}>Xoá</Button>
        </div>
      </div>
      {err && <Message msg={{ type: "err", text: err }} />}
      <Card padded>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Tên form"><Input value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></Field>
          <Field label="Nhà cung cấp" hint="Chỉ admin thấy"><Input value={supplier} placeholder="vd: Anh Minh - Quảng Châu" onChange={(e) => { setSupplier(e.target.value); setDirty(true); }} /></Field>
          <Field label="Ghi chú cho nhà cung cấp" className="md:col-span-2"><Textarea value={note} onChange={(e) => { setNote(e.target.value); setDirty(true); }} /></Field>
        </div>
        {q.submitted_at && <p className="mt-2 text-[13px] text-[#16a34a]">Nhà cung cấp đã gửi báo giá lúc {dt(q.submitted_at)}</p>}
      </Card>

      <div className="overflow-x-auto rounded-[12px] border border-[#e5e5e7] bg-white">
        <table className="w-full min-w-[900px] text-[13px]">
          <thead className="bg-[#fafafa] text-left text-[12px] font-semibold text-[#52525b]">
            <tr>
              <th className="w-10 px-2 py-2 text-center">STT</th><th className="w-20 px-2 py-2">Hình ảnh</th><th className="px-2 py-2">Tên món hàng</th>
              <th className="w-24 px-2 py-2">Số lượng</th><th className="w-28 px-2 py-2">Unit</th>
              <th className="w-28 px-2 py-2 text-right">Báo giá</th><th className="w-28 px-2 py-2 text-right">Phí vận chuyển</th><th className="w-32 px-2 py-2 text-right">Tiền Việt</th><th className="w-24 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {items.map((i, k) => (
              <tr key={i.id} className="border-t border-[#f0f0f2] align-middle">
                <td className="px-2 py-2 text-center text-[#71717a]">{k + 1}</td>
                <td className="px-2 py-2">
                  <label className="relative grid h-14 w-14 cursor-pointer place-items-center overflow-hidden rounded-[8px] border border-dashed border-[#d4d4d8] bg-[#fafafa]" title={i.image_url ? "Đổi ảnh" : "Chọn ảnh"}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {i.image_url ? <img src={i.image_url} alt="" className="h-full w-full object-cover" /> : busyImg === i.id ? null : <ImagePlus size={16} className="text-[#a1a1aa]" />}
                    {busyImg === i.id && <Loader2 size={16} className="absolute animate-spin text-[#71717a]" />}
                    <input type="file" accept="image/*" className="sr-only" disabled={busyImg === i.id} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; pick(i.id, f); }} />
                  </label>
                  {i.image_url && <button type="button" className="mt-1 text-[11px] text-[#dc2626]" onClick={() => patch(i.id, { image_url: null })}>Bỏ ảnh</button>}
                </td>
                <td className="px-2 py-2"><Input value={i.name} placeholder="Tên món" onChange={(e) => patch(i.id, { name: e.target.value })} /></td>
                <td className="px-2 py-2"><Input type="number" min={0} value={i.qty} onChange={(e) => patch(i.id, { qty: Number(e.target.value) })} /></td>
                <td className="px-2 py-2">
                  <Select value={i.unit} onChange={(e) => patch(i.id, { unit: e.target.value })}>{[...new Set([...UNITS, i.unit])].map((u) => <option key={u} value={u}>{u}</option>)}</Select>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{vnd(i.price_vnd)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{vnd(i.ship_vnd)}</td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">{vnd(lineTotal(i))}</td>
                <td className="px-2 py-2">
                  <div className="flex items-center justify-end gap-0.5 text-[#71717a]">
                    <button type="button" className="rounded p-1 hover:bg-[#f4f4f5] disabled:opacity-30" disabled={k === 0} onClick={() => move(k, -1)} aria-label="Lên"><ArrowUp size={14} /></button>
                    <button type="button" className="rounded p-1 hover:bg-[#f4f4f5] disabled:opacity-30" disabled={k === items.length - 1} onClick={() => move(k, 1)} aria-label="Xuống"><ArrowDown size={14} /></button>
                    <button type="button" className="rounded p-1 text-[#dc2626] hover:bg-[#fef2f2]" onClick={() => del(i.id)} aria-label="Xoá món"><X size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={9} className="px-3 py-6 text-center text-[#71717a]">Chưa có món nào.</td></tr>}
          </tbody>
          <tfoot>
            <tr className="border-t border-[#e5e5e7] bg-[#fafafa]">
              <td colSpan={7} className="px-2 py-2 text-right font-semibold">Tổng cộng</td>
              <td className="px-2 py-2 text-right font-bold tabular-nums">{vnd(quoteTotal(items))}</td><td />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" icon={<Plus size={16} />} onClick={add}>Thêm món</Button>
        <Button className="ml-auto" loading={saving} disabled={!dirty} onClick={save}>{dirty ? "Lưu thay đổi" : "Đã lưu"}</Button>
      </div>
      <p className="text-[12px] text-[#71717a]">Báo giá, Phí vận chuyển do nhà cung cấp điền (VND, đã gồm chi phí về đến Việt Nam). Tiền Việt = Số lượng × Báo giá + Phí vận chuyển.</p>
    </div>
  );
}
