"use client";
/* App Windows → Bảng in của 1 bước: xem trước từng tờ ĐÚNG khổ giấy, thấy rõ vùng in (mép giấy · lề máy in không in tới ·
   khung nội dung · kích thước), chọn máy in / số bản / màu → in thẳng (không lề, 100% — app tự đặt, không cần chỉnh trong Windows).
   Mỗi tờ được dựng thành ảnh 300 DPI rồi gửi qua cầu nối Electron (desktop/preload.js). */
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Printer, RefreshCw, X } from "lucide-react";
import { bridge, type PrinterInfo } from "@/lib/printShop/desktop";
import type { Profile, Sheet } from "@/lib/printShop/layout";
import { buildPdf, contentBox, downloadPdf, renderSheet, type ImgSrc } from "@/lib/printShop/pdf";
import { Button, toast } from "@/components/admin/ui";
import { cx } from "@/components/admin/styles";

const PKEY = "taylana-printer", MKEY = (p: string) => `taylana-margin:${p}`;
const DPIS = [300, 600] as const;

export function PrintDialog({ title, sheets, pr, src, fileName, onPrinted, onClose }: {
  title: string; sheets: Sheet[]; pr: Profile; src: ImgSrc; fileName: string; onPrinted: () => void; onClose: () => void;
}) {
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [printer, setPrinter] = useState("");
  const [copies, setCopies] = useState(1);
  const [color, setColor] = useState(true);
  const [dpi, setDpi] = useState<(typeof DPIS)[number]>(300);
  const [margin, setMargin] = useState(3); // lề máy in không in tới (mm) — mỗi máy in nhớ riêng
  const [page, setPage] = useState(0);
  const [prev, setPrev] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState("");
  const [showZone, setShowZone] = useState(true);
  const b = bridge();

  const loadPrinters = async () => {
    const list = (await b?.printers().catch(() => [])) ?? [];
    setPrinters(list);
    const saved = localStorage.getItem(PKEY);
    setPrinter((cur) => cur || (list.find((p) => p.name === saved) ?? list.find((p) => p.isDefault) ?? list[0])?.name || "");
  };
  useEffect(() => { loadPrinters(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!printer) return; localStorage.setItem(PKEY, printer); const m = Number(localStorage.getItem(MKEY(printer))); setMargin(Number.isFinite(m) && localStorage.getItem(MKEY(printer)) !== null ? m : 3); }, [printer]);
  const setMarginSave = (v: number) => { setMargin(v); if (printer) localStorage.setItem(MKEY(printer), String(v)); };

  // ảnh xem trước (~70 DPI), dựng dần
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const i of [page, ...sheets.map((_, k) => k).filter((k) => k !== page)]) {
        if (stop || prev[i]) continue;
        const c = await renderSheet(sheets[i], pr, src, 70).catch(() => null);
        if (!stop && c) setPrev((m) => ({ ...m, [i]: c.toDataURL("image/jpeg", 0.85) }));
      }
    })();
    return () => { stop = true; };
  }, [page, sheets]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = sheets[page];
  const landscape = s ? s.pw > s.ph : false;
  // nội dung nào nằm trong vùng lề máy in → cảnh báo (máy in thường không in tới sát mép)
  const risk = useMemo(() => {
    let min = Infinity;
    for (const sh of sheets) { const c = contentBox(sh, pr); if (c) min = Math.min(min, c.x, c.y, sh.pw - c.x - c.w, sh.ph - c.y - c.h); }
    return Number.isFinite(min) ? Math.max(0, min) : null;
  }, [sheets, pr]);
  const box = s ? contentBox(s, pr) : null;
  const cm = (v: number) => String(+(v / 10).toFixed(1)).replace(".", ",");

  async function render(on: (d: number) => void) {
    const pages: ArrayBuffer[] = [];
    for (const [i, sh] of sheets.entries()) {
      on(i);
      const c = await renderSheet(sh, pr, src, dpi);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.95));
      if (!blob) throw new Error("Không dựng được tờ " + (i + 1));
      pages.push(await blob.arrayBuffer());
    }
    return pages;
  }
  async function print(dialog: boolean) {
    if (!b) return toast("Chỉ in thẳng được trong app Taylana", "err");
    if (!printer && !dialog) return toast("Chưa chọn máy in", "err");
    try {
      const pages = await render((d) => setBusy(`Đang dựng tờ ${d + 1}/${sheets.length}`));
      setBusy("Đang gửi tới máy in…");
      const r = await b.print({ pages, widthMm: s.pw, heightMm: s.ph, printer, copies, color, dialog });
      if (!r.ok) throw new Error(r.error || "Máy in báo lỗi");
      toast(`Đã gửi ${sheets.length} tờ × ${copies} bản tới máy in`);
      onPrinted();
    } catch (e) { toast(e instanceof Error ? e.message : "In thất bại", "err"); }
    setBusy("");
  }
  async function savePdf() {
    try { setBusy("Đang tạo PDF…"); downloadPdf(await buildPdf(sheets, pr, src, { onProgress: (d, t) => setBusy(`Đang tạo PDF ${d}/${t}`) }), fileName); }
    catch (e) { toast(e instanceof Error ? e.message : "Tạo PDF thất bại", "err"); }
    setBusy("");
  }

  const row = "flex items-center justify-between gap-3 py-1.5 text-[13px]";
  const inp = "h-9 w-full rounded-[8px] border border-[#3f3f46] bg-[#18181b] px-2 text-[13px] text-white outline-none focus:border-[#ff5fa2]";
  return (
    <div className="fixed inset-0 z-[85] flex flex-col bg-[#0a0a0a] text-white" role="dialog" aria-modal>
      <div className="flex items-center gap-3 border-b border-[#27272a] px-5 py-3">
        <Printer size={18} className="text-[#ff5fa2]" />
        <p className="text-[15px] font-semibold">In · {title}</p>
        <span className="text-[12px] text-[#a1a1aa]">{sheets.length} tờ · {s?.paper}</span>
        <button type="button" onClick={onClose} className="ml-auto grid h-9 w-9 place-items-center rounded-[8px] hover:bg-[#27272a]" aria-label="Đóng"><X size={18} /></button>
      </div>
      <div className="flex min-h-0 flex-1">
        {/* xem trước */}
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 bg-[#18181b] p-6">
          {s && (
            <div className="relative max-h-full" style={{ aspectRatio: `${s.pw} / ${s.ph}`, height: "min(100%, calc(100dvh - 190px))" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {prev[page] ? <img src={prev[page]} alt="" className="absolute inset-0 h-full w-full bg-white shadow-[0_10px_40px_rgb(0_0_0/0.6)]" /> : <div className="absolute inset-0 grid place-items-center bg-white text-[13px] text-[#71717a]">Đang dựng…</div>}
              <svg viewBox={`0 0 ${s.pw} ${s.ph}`} className="pointer-events-none absolute inset-0 h-full w-full">
                {showZone && margin > 0 && (
                  <>
                    <defs><pattern id="hz" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.2" height="3" fill="#ff5fa2" opacity="0.45" /></pattern></defs>
                    <path fillRule="evenodd" fill="url(#hz)" d={`M0 0H${s.pw}V${s.ph}H0Z M${margin} ${margin}V${s.ph - margin}H${s.pw - margin}V${margin}Z`} />
                    <rect x={margin} y={margin} width={s.pw - margin * 2} height={s.ph - margin * 2} fill="none" stroke="#ff5fa2" strokeWidth={0.4} />
                  </>
                )}
                {showZone && box && <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="none" stroke="#2563eb" strokeWidth={0.35} strokeDasharray="2 1.2" />}
              </svg>
              <span className="absolute -top-6 left-0 right-0 text-center text-[11px] text-[#a1a1aa]">{cm(s.pw)} cm</span>
              <span className="absolute -left-10 top-1/2 -translate-y-1/2 -rotate-90 text-[11px] text-[#a1a1aa]">{cm(s.ph)} cm</span>
            </div>
          )}
          <div className="flex items-center gap-2 text-[13px]">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="grid h-8 w-8 place-items-center rounded-full border border-[#3f3f46] disabled:opacity-30"><ChevronLeft size={16} /></button>
            <span className="w-24 text-center tabular-nums">Tờ {page + 1} / {sheets.length}</span>
            <button type="button" disabled={page >= sheets.length - 1} onClick={() => setPage(page + 1)} className="grid h-8 w-8 place-items-center rounded-full border border-[#3f3f46] disabled:opacity-30"><ChevronRight size={16} /></button>
            <label className="ml-4 inline-flex items-center gap-1.5 text-[12px] text-[#d4d4d8]"><input type="checkbox" checked={showZone} onChange={(e) => setShowZone(e.target.checked)} className="accent-[#ff5fa2]" /> Hiện vùng in</label>
          </div>
          {showZone && <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-[#a1a1aa]">
            <span><i className="mr-1 inline-block h-2 w-3 bg-[#ff5fa2]/60 align-middle" />Lề máy in không in tới ({String(margin).replace(".", ",")} mm)</span>
            <span><i className="mr-1 inline-block h-0 w-3 border-t border-dashed border-[#60a5fa] align-middle" />Khung nội dung{box ? ` ${cm(box.w)} × ${cm(box.h)} cm` : ""}</span>
          </p>}
        </div>
        {/* cài đặt */}
        <aside className="flex w-[340px] shrink-0 flex-col border-l border-[#27272a] bg-[#0a0a0a]">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
            <section>
              <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#ff5fa2]">Máy in</p>
              <div className="flex gap-2">
                <select value={printer} onChange={(e) => setPrinter(e.target.value)} className={inp}>
                  {!printers.length && <option value="">Không tìm thấy máy in</option>}
                  {printers.map((p) => <option key={p.name} value={p.name}>{p.displayName || p.name}{p.isDefault ? " (mặc định)" : ""}</option>)}
                </select>
                <button type="button" onClick={loadPrinters} title="Tải lại danh sách máy in" className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-[#3f3f46] hover:border-[#ff5fa2]"><RefreshCw size={14} /></button>
              </div>
            </section>
            <section className="rounded-[10px] border border-[#27272a] p-3">
              <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-[#ff5fa2]">Khổ & tỉ lệ (app tự đặt)</p>
              <div className={row}><span className="text-[#a1a1aa]">Khổ giấy</span><b>{s?.paper.split(" ")[0]} · {cm(s?.pw ?? 0)} × {cm(s?.ph ?? 0)} cm</b></div>
              <div className={row}><span className="text-[#a1a1aa]">Hướng</span><b>{landscape ? "Ngang" : "Dọc"}</b></div>
              <div className={row}><span className="text-[#a1a1aa]">Tỉ lệ</span><b>100% · kích thước thực</b></div>
              <div className={row}><span className="text-[#a1a1aa]">Lề</span><b>Không lề</b></div>
              <div className={row}><span className="text-[#a1a1aa]">Mặt in</span><b>1 mặt</b></div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#71717a]">Đặt đúng khổ <b className="text-[#d4d4d8]">{s?.paper.split(" ")[0]}</b> vào khay. Nếu dùng hộp thoại Windows: giữ “Actual size / 100%”, KHÔNG chọn “Fit to page”.</p>
            </section>
            <section className="space-y-3">
              <label className="block text-[13px]"><span className="text-[#a1a1aa]">Số bản</span>
                <input type="number" min={1} max={50} value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className={cx(inp, "mt-1")} /></label>
              <div className="text-[13px]"><span className="text-[#a1a1aa]">Màu</span>
                <div className="mt-1 grid grid-cols-2 gap-1 rounded-[8px] bg-[#18181b] p-1">
                  {[[true, "Màu"], [false, "Đen trắng"]].map(([v, l]) => <button key={String(v)} type="button" onClick={() => setColor(v as boolean)} className={cx("h-8 rounded-[6px] text-[13px] font-medium", color === v ? "bg-[#ff5fa2] text-white" : "text-[#d4d4d8]")}>{l as string}</button>)}
                </div>
              </div>
              <div className="text-[13px]"><span className="text-[#a1a1aa]">Độ nét ảnh gửi máy in</span>
                <div className="mt-1 grid grid-cols-2 gap-1 rounded-[8px] bg-[#18181b] p-1">
                  {DPIS.map((v) => <button key={v} type="button" onClick={() => setDpi(v)} className={cx("h-8 rounded-[6px] text-[13px] font-medium", dpi === v ? "bg-[#ff5fa2] text-white" : "text-[#d4d4d8]")}>{v} DPI{v === 300 ? " (khuyên dùng)" : ""}</button>)}
                </div>
              </div>
              <label className="block text-[13px]"><span className="text-[#a1a1aa]">Lề máy in không in tới (mm) — nhớ theo máy in</span>
                <input type="number" min={0} max={10} step={0.5} value={margin} onChange={(e) => setMarginSave(Math.max(0, Math.min(10, Number(e.target.value) || 0)))} className={cx(inp, "mt-1")} />
                <span className="mt-1 block text-[11px] text-[#71717a]">Máy in phun thường 3 mm; máy in tràn viền (borderless) để 0.</span></label>
            </section>
            {risk !== null && risk < margin && (
              <p className="flex gap-2 rounded-[10px] border border-[#ff5fa2]/50 bg-[#ff5fa2]/10 p-3 text-[12px] leading-relaxed text-[#fbcfe8]">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#ff5fa2]" />
                <span>Nội dung cách mép giấy chỉ {String(+risk.toFixed(1)).replace(".", ",")} mm, nhỏ hơn lề máy in ({String(margin).replace(".", ",")} mm) → phần sát mép có thể bị mất. Bật chế độ in tràn viền của máy in, hoặc kiểm tra vạch cắt sau khi in thử 1 tờ.</span>
              </p>
            )}
          </div>
          <div className="space-y-2 border-t border-[#27272a] p-4">
            {busy && <p className="text-center text-[12px] text-[#ff5fa2]">{busy}</p>}
            <Button className="w-full" icon={<Printer size={16} />} disabled={!!busy || !printer} onClick={() => print(false)}>In {sheets.length} tờ{copies > 1 ? ` × ${copies}` : ""}</Button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!!busy} onClick={() => print(true)} className="h-9 rounded-[8px] border border-[#3f3f46] text-[12px] font-medium hover:border-[#ff5fa2] disabled:opacity-40">Hộp thoại Windows</button>
              <button type="button" disabled={!!busy} onClick={savePdf} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] border border-[#3f3f46] text-[12px] font-medium hover:border-[#ff5fa2] disabled:opacity-40"><Download size={13} /> Lưu PDF</button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
