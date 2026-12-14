"use client";
/* Nhà cung cấp xem danh sách món cần mua (ảnh, tên, số lượng, unit) và điền Báo giá + Phí vận chuyển bằng VND
   (đã gồm chi phí về đến Việt Nam). Tiền Việt tự tính. Đọc / gửi qua 2 hàm SQL theo token — không xem được dữ liệu khác. */
import { useEffect, useState } from "react";
import { Copy, Download, ExternalLink, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fmtVnd, lineTotal, parseVnd, quoteTotal, vnd, type QuoteItem } from "@/lib/supplierQuote";

type Data = { title: string; note: string; submitted_at: string | null; items: QuoteItem[] };

export function SupplierForm({ token }: { token: string }) {
  const [d, setD] = useState<Data | null | undefined>(undefined);
  const [items, setItems] = useState<QuoteItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [view, setView] = useState<QuoteItem | null>(null);

  useEffect(() => {
    createClient().rpc("get_supplier_quote", { p_token: token }).then(({ data, error }) => {
      if (error || !data) { setD(null); return; }
      const x = data as Data; setD(x); setItems(x.items);
    });
  }, [token]);

  const patch = (id: string, p: Partial<QuoteItem>) => { setItems((a) => a.map((i) => (i.id === id ? { ...i, ...p } : i))); setMsg(null); };
  const submit = async () => {
    setSaving(true); setMsg(null);
    const { data, error } = await createClient().rpc("submit_supplier_quote", { p_token: token, p_items: items.map((i) => ({ id: i.id, price_vnd: i.price_vnd, ship_vnd: i.ship_vnd, supplier_note: i.supplier_note ?? "" })) });
    setSaving(false);
    setMsg(error || !data ? { ok: false, text: "Gửi không được, vui lòng thử lại." } : { ok: true, text: "Đã gửi báo giá. Cảm ơn bạn! Có thể sửa và gửi lại bất cứ lúc nào." });
  };

  if (d === undefined) return <div className="grid min-h-dvh place-items-center bg-[#f7f7f8]"><Loader2 className="animate-spin text-[#a1a1aa]" /></div>;
  if (d === null) return <div className="grid min-h-dvh place-items-center bg-[#f7f7f8] px-4 text-center text-[15px] text-[#52525b]">Link báo giá không tồn tại hoặc đã bị xoá.</div>;

  const inp = "h-9 w-full rounded-[8px] border border-[#d4d4d8] bg-white px-2 text-right tabular-nums outline-none focus:border-[#18181b] disabled:bg-[#f4f4f5] disabled:text-[#71717a]";
  return (
    <div className="min-h-dvh bg-[#f7f7f8] px-3 py-6 text-[#18181b] sm:px-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <div>
          <h1 className="text-[22px] font-bold">{d.title || "Báo giá"}</h1>
          {d.note && <p className="mt-1 whitespace-pre-line text-[14px] text-[#52525b]">{d.note}</p>}
          <p className="mt-2 text-[13px] text-[#71717a]">Vui lòng điền <b>Báo giá</b> (đơn giá 1 unit) và <b>Phí vận chuyển</b> bằng <b>tiền Việt (VND)</b>, đã gồm mọi chi phí vận chuyển về đến Việt Nam. Bấm vào ảnh để xem lớn, copy hoặc tải về.</p>
        </div>
        <div className="overflow-x-auto rounded-[12px] border border-[#e5e5e7] bg-white">
          <table className="w-full min-w-[820px] text-[14px]">
            <thead className="bg-[#fafafa] text-left text-[12px] font-semibold text-[#52525b]">
              <tr>
                <th className="w-12 px-2 py-2 text-center">STT</th><th className="w-24 px-2 py-2">Hình ảnh</th><th className="px-2 py-2">Tên món hàng</th>
                <th className="w-20 px-2 py-2 text-right">Số lượng</th><th className="w-20 px-2 py-2">Unit</th>
                <th className="w-36 px-2 py-2 text-right">Báo giá (VND)</th><th className="w-36 px-2 py-2 text-right">Phí vận chuyển (VND)</th><th className="w-36 px-2 py-2 text-right">Tiền Việt</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i, k) => (
                <tr key={i.id} className="border-t border-[#f0f0f2] align-middle">
                  <td className="px-2 py-2 text-center text-[#71717a]">{k + 1}</td>
                  <td className="px-2 py-2">
                    {i.image_url ? (
                      <button type="button" onClick={() => setView(i)} className="block h-16 w-16 overflow-hidden rounded-[8px] border border-[#e5e5e7]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={i.image_url} alt={i.name} className="h-full w-full object-cover" />
                      </button>
                    ) : <span className="text-[#a1a1aa]">—</span>}
                  </td>
                  <td className="px-2 py-2 font-medium">{i.name}{i.chosen_at && <span className="ml-2 rounded-full bg-[#dcfce7] px-2 py-0.5 text-[11px] font-semibold text-[#16a34a]">Đã chốt</span>}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{Number(i.qty).toLocaleString("vi-VN")}</td>
                  <td className="px-2 py-2">{i.unit}</td>
                  <td className="px-2 py-2"><input inputMode="numeric" className={inp} placeholder="0" disabled={!!i.chosen_at} value={fmtVnd(i.price_vnd)} onChange={(e) => patch(i.id, { price_vnd: parseVnd(e.target.value) })} /></td>
                  <td className="px-2 py-2"><input inputMode="numeric" className={inp} placeholder="0" disabled={!!i.chosen_at} value={fmtVnd(i.ship_vnd)} onChange={(e) => patch(i.id, { ship_vnd: parseVnd(e.target.value) })} /></td>
                  <td className="px-2 py-2 text-right font-semibold tabular-nums">{vnd(lineTotal(i))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#e5e5e7] bg-[#fafafa]">
                <td colSpan={7} className="px-2 py-3 text-right font-semibold">Tổng cộng</td>
                <td className="px-2 py-3 text-right text-[15px] font-bold tabular-nums">{vnd(quoteTotal(items))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {msg && <p className={`text-[14px] ${msg.ok ? "text-[#16a34a]" : "text-[#dc2626]"}`}>{msg.text}</p>}
          <button type="button" onClick={submit} disabled={saving} className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#18181b] px-6 text-[15px] font-semibold text-white disabled:opacity-60">
            {saving && <Loader2 size={16} className="animate-spin" />}Gửi báo giá
          </button>
        </div>
      </div>
      {view?.image_url && <Lightbox item={view} onClose={() => setView(null)} />}
    </div>
  );
}

function Lightbox({ item, onClose }: { item: QuoteItem; onClose: () => void }) {
  const url = item.image_url!;
  const [note, setNote] = useState("");
  const blob = async () => { const r = await fetch(url); if (!r.ok) throw new Error(); return r.blob(); };
  const copy = async () => {
    try {
      // khay nhớ tạm chỉ nhận PNG → chuyển ảnh sang PNG
      const bmp = await createImageBitmap(await blob());
      const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d")!.drawImage(bmp, 0, 0);
      const png = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j()), "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      setNote("Đã copy ảnh");
    } catch { setNote("Máy không cho copy ảnh — hãy nhấn giữ vào ảnh để copy, hoặc mở tab mới."); }
  };
  const download = async () => {
    try {
      const b = await blob();
      const ext = (b.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${item.name || "anh"}.${ext}`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch { window.open(url, "_blank"); }
  };
  const btn = "inline-flex h-10 items-center gap-2 rounded-[10px] bg-white px-4 text-[14px] font-semibold text-[#18181b]";
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 p-4" onClick={onClose}>
      <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-full bg-white/90 p-2" aria-label="Đóng"><X size={18} /></button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={item.name} className="max-h-[75dvh] max-w-full rounded-[8px] object-contain" onClick={(e) => e.stopPropagation()} />
      <p className="text-[14px] font-medium text-white">{item.name}</p>
      <div className="flex flex-wrap justify-center gap-2" onClick={(e) => e.stopPropagation()}>
        <button type="button" className={btn} onClick={copy}><Copy size={16} />Copy ảnh</button>
        <button type="button" className={btn} onClick={download}><Download size={16} />Tải về</button>
        <a className={btn} href={url} target="_blank" rel="noreferrer"><ExternalLink size={16} />Mở tab mới</a>
      </div>
      {note && <p className="text-[13px] text-white/80">{note}</p>}
    </div>
  );
}
