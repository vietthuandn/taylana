"use client";
/* Báo giá nhà cung cấp (chỉ admin).
   Tab "Cần mua": danh sách món cần mua (ảnh, tên, số lượng, unit).
   Tab "Form báo giá": mỗi form chọn món từ danh sách cần mua, gửi link /bao-gia/<token> cho 1 nhà cung cấp điền giá (VND).
   Chốt 1 món ở 1 form → món rời danh sách cần mua và tự xoá khỏi các form khác (hàm SQL choose_supplier_item). */
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronLeft, Copy, CopyPlus, ExternalLink, ImagePlus, Loader2, Plus, Trash2, Undo2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadPublicImage, shrinkImage } from "@/lib/upload";
import { UNITS, lineTotal, quoteLink, quoteTotal, vnd, type Need, type Quote, type QuoteItem } from "@/lib/supplierQuote";
import { Badge, Button, Card, EmptyState, Field, Input, Message, Select, Textarea, confirmDialog, cx, toast } from "@/components/admin/ui";

type Row = QuoteItem & { quote_id?: string };
type FullQuote = Quote & { items: Row[] };
const MISSING = "Chưa có bảng báo giá — hãy chạy file supabase/migration_supplier_quotes.sql rồi supabase/migration_supplier_needs.sql trên Supabase.";
const errText = (m: string) => (/supplier_|relation|schema cache|does not exist|column/.test(m) ? MISSING : m);
const msgOf = (e: unknown) => errText(e instanceof Error ? e.message : String(e));
const newId = () => crypto.randomUUID();
const dt = (s: string) => new Date(s).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const bySort = <T extends { sort?: number }>(a: T[]) => [...a].sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0));

async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); toast("Đã copy link"); } catch { prompt("Copy link:", t); }
}
const iconBtn = "rounded p-1 hover:bg-[#f4f4f5] disabled:opacity-30";

function Thumb({ url, size = 56 }: { url: string | null; size?: number }) {
  return (
    <div className="grid shrink-0 place-items-center overflow-hidden rounded-[8px] border border-[#e5e5e7] bg-[#fafafa]" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={16} className="text-[#d4d4d8]" />}
    </div>
  );
}

export function BaoGia() {
  const [tab, setTab] = useState<"can-mua" | "form">("can-mua");
  const [needs, setNeeds] = useState<Need[] | null>(null);
  const [quotes, setQuotes] = useState<FullQuote[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = createClient();
    const [n, q] = await Promise.all([
      sb.from("supplier_needs").select("*").is("closed_at", null).order("sort"),
      sb.from("supplier_quotes").select("*, items:supplier_quote_items(*)").order("created_at", { ascending: false }),
    ]);
    const e = n.error || q.error;
    if (e) { setErr(errText(e.message)); setNeeds([]); setQuotes([]); return; }
    setErr("");
    setNeeds(n.data as Need[]);
    setQuotes((q.data ?? []).map((x) => ({ ...x, items: bySort(x.items as Row[]) })) as FullQuote[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    const { data, error } = await createClient().from("supplier_quotes").insert({ title: "Form báo giá mới" }).select("id").single();
    if (error) return setErr(errText(error.message));
    await load(); setOpen(data.id);
  };
  // Nhân bản: cùng các món chưa chốt (link mới, không chép giá đã điền)
  const duplicate = async (q: FullQuote) => {
    const sb = createClient();
    const { data, error } = await sb.from("supplier_quotes").insert({ title: q.title, supplier: "", note: q.note }).select("id").single();
    if (error) return setErr(errText(error.message));
    const its = q.items.filter((i) => !i.chosen_at);
    if (its.length) {
      const { error: e2 } = await sb.from("supplier_quote_items").insert(its.map((i, k) => ({ quote_id: data.id, sort: k, need_id: i.need_id ?? null, name: i.name, image_url: i.image_url, qty: i.qty, unit: i.unit })));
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

  const cur = quotes?.find((q) => q.id === open);
  if (cur && needs) return <Editor key={cur.id} q={cur} needs={needs} back={() => { setOpen(null); load(); }} reload={load} duplicate={() => duplicate(cur)} remove={() => remove(cur)} />;

  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-[#e5e5e7]">
        {([["can-mua", `Cần mua${needs ? ` (${needs.length})` : ""}`], ["form", `Form báo giá${quotes ? ` (${quotes.length})` : ""}`]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cx("-mb-px border-b-2 px-3 py-2 text-[14px] font-medium", tab === k ? "border-[#ff5fa2] text-[#ff5fa2]" : "border-transparent text-[#52525b] hover:text-[#18181b]")}>{l}</button>
        ))}
      </div>
      {err && <Message msg={{ type: "err", text: err }} />}
      {!needs || !quotes ? <p className="text-[13px] text-[#71717a]">Đang tải...</p> : tab === "can-mua" ? (
        <NeedsTab key={needs.map((n) => n.id).join()} needs={needs} quotes={quotes} reload={load} />
      ) : (
        <>
          <div className="flex justify-end"><Button icon={<Plus size={16} />} onClick={create}>Tạo form báo giá</Button></div>
          {!quotes.length ? <EmptyState>Chưa có form nào. Bấm “Tạo form báo giá”, chọn món từ danh sách cần mua rồi gửi link cho nhà cung cấp.</EmptyState> : (
            <div className="grid gap-3 md:grid-cols-2">
              {quotes.map((q) => (
                <Card key={q.id} padded>
                  <button type="button" className="block w-full text-left" onClick={() => setOpen(q.id)}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-[#18181b]">{q.title || "Không tên"}</p>
                        <p className="truncate text-[13px] text-[#52525b]">{q.supplier || <span className="text-[#a1a1aa]">Chưa ghi nhà cung cấp</span>}</p>
                      </div>
                      {q.submitted_at ? <Badge tone="green">Đã báo giá</Badge> : <Badge>Chờ báo giá</Badge>}
                    </div>
                    <p className="mt-2 text-[13px] text-[#71717a]">
                      {q.items.length} món{q.items.some((i) => i.chosen_at) ? ` · ${q.items.filter((i) => i.chosen_at).length} đã chốt` : ""} · Tổng: <b className="text-[#18181b]">{vnd(quoteTotal(q.items))}</b>{q.submitted_at ? ` · gửi lúc ${dt(q.submitted_at)}` : ""}
                    </p>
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
        </>
      )}
    </div>
  );
}

/* ---------- Tab Cần mua ---------- */
function NeedsTab({ needs, quotes, reload }: { needs: Need[]; quotes: FullQuote[]; reload: () => Promise<void> }) {
  const [rows, setRows] = useState<Need[]>(needs);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [busyImg, setBusyImg] = useState<string | null>(null);

  const patch = (id: string, p: Partial<Need>) => { setRows((a) => a.map((i) => (i.id === id ? { ...i, ...p } : i))); setDirty(true); };
  const add = () => { setRows((a) => [...a, { id: newId(), sort: a.length, name: "", image_url: null, qty: 1, unit: UNITS[0], closed_at: null }]); setDirty(true); };
  const move = (k: number, d: number) => { setRows((a) => { const b = [...a]; [b[k], b[k + d]] = [b[k + d], b[k]]; return b; }); setDirty(true); };
  const del = (id: string) => { setRows((a) => a.filter((i) => i.id !== id)); setDirty(true); };
  const pick = async (id: string, f: File | undefined) => {
    if (!f) return;
    setBusyImg(id); setErr("");
    try { patch(id, { image_url: await uploadPublicImage(await shrinkImage(f, 1600), "bao-gia") }); }
    catch (e) { setErr(e instanceof Error ? e.message : "Lỗi tải ảnh"); }
    setBusyImg(null);
  };
  // các form đang hỏi giá món này
  const asked = (id: string) => quotes.flatMap((q) => q.items.filter((i) => i.need_id === id && !i.chosen_at).map((i) => ({ q, i })));

  const save = async () => {
    setSaving(true); setErr("");
    try {
      const sb = createClient();
      const keep = new Set(rows.map((r) => r.id));
      const gone = needs.filter((n) => !keep.has(n.id)).map((n) => n.id);
      if (gone.length) {
        // xoá khỏi danh sách cần mua → bỏ luôn khỏi các form (món chưa chốt)
        let r = await sb.from("supplier_quote_items").delete().in("need_id", gone).is("chosen_at", null); if (r.error) throw new Error(r.error.message);
        r = await sb.from("supplier_needs").delete().in("id", gone); if (r.error) throw new Error(r.error.message);
      }
      if (rows.length) {
        const r = await sb.from("supplier_needs").upsert(rows.map((n, k) => ({ id: n.id, sort: k, name: n.name.trim(), image_url: n.image_url, qty: Number(n.qty) || 0, unit: n.unit })));
        if (r.error) throw new Error(r.error.message);
      }
      // cập nhật tên / ảnh / số lượng / unit trong các form đang hỏi giá
      const old = new Map(needs.map((n) => [n.id, n]));
      for (const n of rows) {
        const o = old.get(n.id);
        if (!o || (o.name === n.name.trim() && o.image_url === n.image_url && Number(o.qty) === Number(n.qty) && o.unit === n.unit)) continue;
        const r = await sb.from("supplier_quote_items").update({ name: n.name.trim(), image_url: n.image_url, qty: Number(n.qty) || 0, unit: n.unit }).eq("need_id", n.id).is("chosen_at", null);
        if (r.error) throw new Error(r.error.message);
      }
      setDirty(false); toast("Đã lưu"); await reload();
    } catch (e) { setErr(msgOf(e)); }
    setSaving(false);
  };

  return (
    <div className="space-y-3">
      {err && <Message msg={{ type: "err", text: err }} />}
      <div className="overflow-x-auto rounded-[12px] border border-[#e5e5e7] bg-white">
        <table className="w-full min-w-[820px] text-[13px]">
          <thead className="bg-[#fafafa] text-left text-[12px] font-semibold text-[#52525b]">
            <tr>
              <th className="w-10 px-2 py-2 text-center">STT</th><th className="w-20 px-2 py-2">Hình ảnh</th><th className="px-2 py-2">Tên món hàng</th>
              <th className="w-24 px-2 py-2">Số lượng</th><th className="w-28 px-2 py-2">Unit</th><th className="px-2 py-2">Đang hỏi giá</th><th className="w-24 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((n, k) => (
              <tr key={n.id} className="border-t border-[#f0f0f2] align-middle">
                <td className="px-2 py-2 text-center text-[#71717a]">{k + 1}</td>
                <td className="px-2 py-2">
                  <label className="relative block cursor-pointer" title={n.image_url ? "Đổi ảnh" : "Chọn ảnh"}>
                    <Thumb url={n.image_url} />
                    {busyImg === n.id && <Loader2 size={16} className="absolute inset-0 m-auto animate-spin text-[#71717a]" />}
                    <input type="file" accept="image/*" className="sr-only" disabled={busyImg === n.id} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; pick(n.id, f); }} />
                  </label>
                  {n.image_url && <button type="button" className="mt-1 text-[11px] text-[#dc2626]" onClick={() => patch(n.id, { image_url: null })}>Bỏ ảnh</button>}
                </td>
                <td className="px-2 py-2"><Input value={n.name} placeholder="Tên món" onChange={(e) => patch(n.id, { name: e.target.value })} /></td>
                <td className="px-2 py-2"><Input type="number" min={0} value={n.qty} onChange={(e) => patch(n.id, { qty: Number(e.target.value) })} /></td>
                <td className="px-2 py-2"><Select value={n.unit} onChange={(e) => patch(n.id, { unit: e.target.value })}>{[...new Set([...UNITS, n.unit])].map((u) => <option key={u} value={u}>{u}</option>)}</Select></td>
                <td className="px-2 py-2 text-[12px] text-[#52525b]">
                  {asked(n.id).map(({ q, i }) => <div key={i.id}>{q.supplier || q.title || "Form"}: <b className="text-[#18181b]">{vnd(lineTotal(i))}</b></div>)}
                  {!asked(n.id).length && <span className="text-[#a1a1aa]">—</span>}
                </td>
                <td className="px-2 py-2">
                  <div className="flex items-center justify-end gap-0.5 text-[#71717a]">
                    <button type="button" className={iconBtn} disabled={k === 0} onClick={() => move(k, -1)} aria-label="Lên"><ArrowUp size={14} /></button>
                    <button type="button" className={iconBtn} disabled={k === rows.length - 1} onClick={() => move(k, 1)} aria-label="Xuống"><ArrowDown size={14} /></button>
                    <button type="button" className="rounded p-1 text-[#dc2626] hover:bg-[#fef2f2]" onClick={() => del(n.id)} aria-label="Xoá món"><X size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-[#71717a]">Chưa có món nào cần mua.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" icon={<Plus size={16} />} onClick={add}>Thêm món</Button>
        <Button className="ml-auto" loading={saving} disabled={!dirty} onClick={save}>{dirty ? "Lưu thay đổi" : "Đã lưu"}</Button>
      </div>
      <p className="text-[12px] text-[#71717a]">Món đã chốt ở 1 form báo giá sẽ tự rời danh sách này và tự xoá khỏi các form khác.</p>
    </div>
  );
}

/* ---------- Sửa 1 form báo giá ---------- */
function Editor({ q, needs, back, reload, duplicate, remove }: { q: FullQuote; needs: Need[]; back: () => void; reload: () => Promise<void>; duplicate: () => void; remove: () => void }) {
  const [title, setTitle] = useState(q.title);
  const [supplier, setSupplier] = useState(q.supplier);
  const [note, setNote] = useState(q.note);
  const [items, setItems] = useState<Row[]>(q.items);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (!dirty) setItems(q.items); }, [q.items]); // eslint-disable-line react-hooks/exhaustive-deps

  const inForm = new Set(items.map((i) => i.need_id).filter(Boolean));
  const avail = needs.filter((n) => !inForm.has(n.id));
  const addNeeds = (ns: Need[]) => {
    setItems((a) => [...a, ...ns.map((n) => ({ id: newId(), need_id: n.id, name: n.name, image_url: n.image_url, qty: n.qty, unit: n.unit, price_vnd: null, ship_vnd: null, chosen_at: null }))]);
    setDirty(true); setPicking(false);
  };
  const move = (k: number, d: number) => { setItems((a) => { const b = [...a]; [b[k], b[k + d]] = [b[k + d], b[k]]; return b; }); setDirty(true); };
  const del = (id: string) => { setItems((a) => a.filter((i) => i.id !== id)); setDirty(true); };

  const save = async () => {
    setSaving(true); setErr("");
    try {
      const sb = createClient();
      const r1 = await sb.from("supplier_quotes").update({ title: title.trim(), supplier: supplier.trim(), note: note.trim(), updated_at: new Date().toISOString() }).eq("id", q.id);
      if (r1.error) throw new Error(r1.error.message);
      const keep = new Set(items.map((i) => i.id));
      const gone = q.items.filter((i) => !keep.has(i.id)).map((i) => i.id);
      if (gone.length) { const r = await sb.from("supplier_quote_items").delete().in("id", gone); if (r.error) throw new Error(r.error.message); }
      const old = new Set(q.items.map((i) => i.id));
      // món cũ: chỉ đổi thứ tự · món mới: thêm (giá do nhà cung cấp điền)
      for (const [k, i] of items.entries()) {
        if (!old.has(i.id)) continue;
        const r = await sb.from("supplier_quote_items").update({ sort: k }).eq("id", i.id); if (r.error) throw new Error(r.error.message);
      }
      const fresh = items.map((i, k) => ({ i, k })).filter(({ i }) => !old.has(i.id));
      if (fresh.length) {
        const r = await sb.from("supplier_quote_items").insert(fresh.map(({ i, k }) => ({ id: i.id, quote_id: q.id, sort: k, need_id: i.need_id, name: i.name, image_url: i.image_url, qty: i.qty, unit: i.unit })));
        if (r.error) throw new Error(r.error.message);
      }
      setDirty(false); toast("Đã lưu"); await reload();
    } catch (e) { setErr(msgOf(e)); }
    setSaving(false);
  };
  const choose = async (i: Row) => {
    if (!(await confirmDialog(`Chốt "${i.name}" với ${supplier || "nhà cung cấp này"} (${vnd(lineTotal(i))})? Món sẽ rời danh sách cần mua và tự xoá khỏi các form báo giá khác.`, { title: "Chốt món", ok: "Chốt", danger: false }))) return;
    setBusy(i.id); setErr("");
    const { error } = await createClient().rpc("choose_supplier_item", { p_item: i.id });
    if (error) setErr(errText(error.message)); else { toast("Đã chốt"); await reload(); }
    setBusy(null);
  };
  const unchoose = async (i: Row) => {
    if (!(await confirmDialog(`Bỏ chốt "${i.name}"? Món quay lại danh sách cần mua (các form khác đã xoá món này thì phải chọn lại).`, { title: "Bỏ chốt", ok: "Bỏ chốt", danger: false }))) return;
    setBusy(i.id); setErr("");
    const { error } = await createClient().rpc("unchoose_supplier_item", { p_item: i.id });
    if (error) setErr(errText(error.message)); else await reload();
    setBusy(null);
  };
  const leave = async () => { if (dirty && !(await confirmDialog("Bỏ các thay đổi chưa lưu?", { ok: "Bỏ thay đổi" }))) return; back(); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" icon={<ChevronLeft size={16} />} onClick={leave}>Danh sách</Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={<Copy size={14} />} onClick={() => copyText(quoteLink(q.token))}>Copy link gửi nhà cung cấp</Button>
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
        <table className="w-full min-w-[960px] text-[13px]">
          <thead className="bg-[#fafafa] text-left text-[12px] font-semibold text-[#52525b]">
            <tr>
              <th className="w-10 px-2 py-2 text-center">STT</th><th className="w-20 px-2 py-2">Hình ảnh</th><th className="px-2 py-2">Tên món hàng</th>
              <th className="w-20 px-2 py-2 text-right">Số lượng</th><th className="w-20 px-2 py-2">Unit</th>
              <th className="w-28 px-2 py-2 text-right">Báo giá</th><th className="w-28 px-2 py-2 text-right">Phí vận chuyển</th><th className="w-32 px-2 py-2 text-right">Tiền Việt</th><th className="w-40 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {items.map((i, k) => (
              <tr key={i.id} className={cx("border-t border-[#f0f0f2] align-middle", i.chosen_at && "bg-[#f0fdf4]")}>
                <td className="px-2 py-2 text-center text-[#71717a]">{k + 1}</td>
                <td className="px-2 py-2"><Thumb url={i.image_url} /></td>
                <td className="px-2 py-2 font-medium">{i.name}{i.chosen_at && <span className="ml-2"><Badge tone="green">Đã chốt</Badge></span>}</td>
                <td className="px-2 py-2 text-right tabular-nums">{Number(i.qty).toLocaleString("vi-VN")}</td>
                <td className="px-2 py-2">{i.unit}</td>
                <td className="px-2 py-2 text-right tabular-nums">{vnd(i.price_vnd)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{vnd(i.ship_vnd)}</td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">{vnd(lineTotal(i))}</td>
                <td className="px-2 py-2">
                  <div className="flex items-center justify-end gap-1 text-[#71717a]">
                    {i.chosen_at ? (
                      <Button size="sm" variant="secondary" icon={<Undo2 size={14} />} loading={busy === i.id} disabled={dirty} onClick={() => unchoose(i)}>Bỏ chốt</Button>
                    ) : (
                      <Button size="sm" icon={<Check size={14} />} loading={busy === i.id} disabled={dirty || i.price_vnd === null || !q.items.some((x) => x.id === i.id)} title={dirty ? "Lưu trước khi chốt" : i.price_vnd === null ? "Chưa có báo giá" : ""} onClick={() => choose(i)}>Chốt</Button>
                    )}
                    <button type="button" className={iconBtn} disabled={k === 0} onClick={() => move(k, -1)} aria-label="Lên"><ArrowUp size={14} /></button>
                    <button type="button" className={iconBtn} disabled={k === items.length - 1} onClick={() => move(k, 1)} aria-label="Xuống"><ArrowDown size={14} /></button>
                    <button type="button" className="rounded p-1 text-[#dc2626] hover:bg-[#fef2f2]" onClick={() => del(i.id)} aria-label="Bỏ khỏi form"><X size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={9} className="px-3 py-6 text-center text-[#71717a]">Chưa có món nào — bấm “Chọn món cần mua”.</td></tr>}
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
        <Button variant="secondary" icon={<Plus size={16} />} onClick={() => setPicking(true)}>Chọn món cần mua</Button>
        <Button className="ml-auto" loading={saving} disabled={!dirty} onClick={save}>{dirty ? "Lưu thay đổi" : "Đã lưu"}</Button>
      </div>
      <p className="text-[12px] text-[#71717a]">Báo giá, Phí vận chuyển do nhà cung cấp điền (VND, đã gồm chi phí về đến Việt Nam). Tiền Việt = Số lượng × Báo giá + Phí vận chuyển. Sửa tên / ảnh / số lượng ở tab “Cần mua”.</p>
      {picking && <Picker avail={avail} onPick={addNeeds} onClose={() => setPicking(false)} />}
    </div>
  );
}

function Picker({ avail, onPick, onClose }: { avail: Need[]; onPick: (n: Need[]) => void; onClose: () => void }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setSel((s) => { const t = new Set(s); if (t.has(id)) t.delete(id); else t.add(id); return t; });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-[14px] bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#e5e5e7] px-4 py-3">
          <p className="text-[15px] font-semibold">Chọn món cần mua</p>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[#f4f4f5]" aria-label="Đóng"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {!avail.length && <p className="p-4 text-center text-[13px] text-[#71717a]">Không còn món nào để chọn (đã có hết trong form, hoặc danh sách cần mua đang trống).</p>}
          {avail.length > 1 && (
            <button type="button" className="mb-1 px-2 text-[13px] font-medium text-[#ff5fa2]" onClick={() => setSel(sel.size === avail.length ? new Set() : new Set(avail.map((n) => n.id)))}>
              {sel.size === avail.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
          )}
          {avail.map((n) => (
            <label key={n.id} className="flex cursor-pointer items-center gap-3 rounded-[10px] px-2 py-2 hover:bg-[#fafafa]">
              <input type="checkbox" checked={sel.has(n.id)} onChange={() => toggle(n.id)} className="h-4 w-4 accent-[#ff5fa2]" />
              <Thumb url={n.image_url} size={44} />
              <span className="min-w-0 flex-1 truncate text-[14px]">{n.name || "Không tên"}</span>
              <span className="text-[13px] text-[#71717a]">{Number(n.qty).toLocaleString("vi-VN")} {n.unit}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2 border-t border-[#e5e5e7] px-4 py-3">
          <Button variant="secondary" onClick={onClose}>Huỷ</Button>
          <Button disabled={!sel.size} onClick={() => onPick(avail.filter((n) => sel.has(n.id)))}>Thêm {sel.size || ""} món</Button>
        </div>
      </div>
    </div>
  );
}
