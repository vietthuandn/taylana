"use client";

/* Tách trang scan booklet → từng trang lẻ (xử lý 100% trên trình duyệt, không upload).
   Bản scan mỗi ảnh = 2 trang cạnh nhau, theo thứ tự: (n–1), (2–3), (4–5)… — ví dụ 8 trang: 8-1, 2-3, 4-5, 6-7.
   Mỗi ảnh cắt đôi: nửa trái / nửa phải → trang tương ứng → tải .zip "trang-01.jpg" … "trang-n.jpg" (12 × 12 cm, 300 DPI). */
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, RotateCcw, Upload, X } from "lucide-react";
import { BOOKLET_PAGE_CM, cmToPx } from "@/lib/printSpecs";
import { ACCEPT_IMG, canvasToJpeg, loadImage, newCanvas, saveZip, type LoadedImage } from "@/lib/imageTools";
import { Button, Card, toast } from "@/components/admin/ui";
import { cx } from "@/components/admin/styles";

const COUNTS = [4, 8, 12, 16];
const PAGE_PX = cmToPx(BOOKLET_PAGE_CM);
/** cặp trang của ảnh scan thứ i (0 = bìa sau | bìa trước) */
const pairOf = (n: number, i: number) => (i === 0 ? [n, 1] : [2 * i, 2 * i + 1]);
const pad = (x: number) => String(x).padStart(2, "0");
const byName = (a: LoadedImage, b: LoadedImage) => a.name.localeCompare(b.name, "vi", { numeric: true });

export function ScanSplitter() {
  const [n, setN] = useState(8);
  const [scans, setScans] = useState<LoadedImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => scans.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const need = n / 2;

  async function add(files: File[]) {
    const imgs = await Promise.all(files.filter((f) => f.type.startsWith("image/")).map(loadImage));
    const bad = imgs.filter((x) => x.error);
    if (bad.length) toast(`${bad.length} ảnh không đọc được`, "err");
    setScans((c) => [...c, ...imgs.filter((x) => !x.error)].sort(byName));
  }
  const move = (i: number, d: number) => setScans((c) => { const a = [...c], j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; });

  async function download() {
    setBusy(true);
    try {
      const files: { name: string; blob: Blob }[] = [];
      for (const [i, s] of scans.slice(0, need).entries()) {
        const half = s.el.naturalWidth / 2, H = s.el.naturalHeight;
        for (const [k, page] of pairOf(n, i).entries()) {
          const { c, ctx } = newCanvas(PAGE_PX, PAGE_PX);
          // nửa trái (k = 0) / nửa phải (k = 1) của ảnh scan → phủ kín trang 12 × 12 cm
          const sc = Math.max(PAGE_PX / half, PAGE_PX / H), dw = half * sc, dh = H * sc;
          ctx.drawImage(s.el, k * half, 0, half, H, (PAGE_PX - dw) / 2, (PAGE_PX - dh) / 2, dw, dh);
          files.push({ name: `trang-${pad(page)}.jpg`, blob: await canvasToJpeg(c) });
        }
      }
      files.sort((a, b) => a.name.localeCompare(b.name));
      await saveZip(files, `Taylana-Booklet-${n}-trang-tach-tu-scan.zip`);
      toast("Đã tải xuống");
    } catch (e) { toast(e instanceof Error ? e.message : "Xuất file thất bại", "err"); }
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <Card title="Tách trang scan" description="Mỗi ảnh scan gồm 2 trang cạnh nhau, theo thứ tự: bìa sau – bìa trước, rồi 2-3, 4-5… Công cụ cắt đôi thành từng trang lẻ. Ảnh chỉ xử lý trên máy bạn."
        actions={scans.length ? <Button variant="ghost" size="sm" icon={<RotateCcw size={16} />} onClick={() => setScans([])}>Làm lại</Button> : undefined}>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="font-medium">Số trang booklet:</span>
          {COUNTS.map((c) => <button key={c} type="button" onClick={() => setN(c)} className={cx("h-8 rounded-full border px-3 font-medium", n === c ? "border-[#ff5fa2] bg-[#fff0f6] text-[#ff5fa2]" : "border-[#e5e5e7] text-[#52525b]")}>{c} trang</button>)}
          <span className="text-[#71717a]">→ cần {need} ảnh scan: {Array.from({ length: need }, (_, i) => pairOf(n, i).join("-")).join(", ")}</span>
        </div>
        <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); }}
          className={cx("grid w-full place-items-center gap-1 rounded-[12px] border-2 border-dashed px-4 py-8 text-[14px] text-[#52525b]", over ? "border-[#ff5fa2] bg-[#fff5f9]" : "border-[#d4d4d8] hover:border-[#ff5fa2]")}>
          <Upload size={20} className="text-[#ff5fa2]" />
          <span><b>Kéo thả ảnh scan</b> vào đây hoặc bấm để chọn</span>
          <span className="text-[12px] text-[#a1a1aa]">Tự xếp theo tên file (1, 2, 3…) — đổi thứ tự bằng mũi tên nếu cần</span>
        </button>
        <input ref={input} type="file" multiple accept={ACCEPT_IMG} className="sr-only" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) add(f); }} />
      </Card>

      {scans.length > 0 && (
        <Card title="Xem trước" description={scans.length !== need ? `Đang có ${scans.length} ảnh, cần ${need} ảnh cho booklet ${n} trang${scans.length > need ? " — ảnh thừa sẽ bỏ qua" : ""}.` : "Đường chấm ở giữa là chỗ cắt."}>
          <ul className="grid gap-4 md:grid-cols-2">
            {scans.map((s, i) => {
              const p = i < need ? pairOf(n, i) : null;
              return (
                <li key={s.id} className={cx(!p && "opacity-40")}>
                  <div className="relative overflow-hidden rounded-[4px] border border-[#e5e5e7] bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.url} alt="" className="block w-full" />
                    <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 border-l-2 border-dashed border-[#ff5fa2]" />
                    {p && <><span className="absolute bottom-1 left-1 rounded-[4px] bg-black/60 px-1.5 text-[11px] font-semibold text-white">trang {p[0]}</span>
                      <span className="absolute bottom-1 right-1 rounded-[4px] bg-black/60 px-1.5 text-[11px] font-semibold text-white">trang {p[1]}</span></>}
                  </div>
                  <div className="mt-1.5 flex items-center gap-1 text-[12px] text-[#52525b]">
                    <span className="min-w-0 flex-1 truncate" title={s.name}>{i + 1}. {s.name}{p ? ` → ${p[0]} | ${p[1]}` : " · bỏ qua"}</span>
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Lên" className="p-1 disabled:opacity-30"><ArrowUp size={14} /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === scans.length - 1} aria-label="Xuống" className="p-1 disabled:opacity-30"><ArrowDown size={14} /></button>
                    <button type="button" onClick={() => setScans((c) => c.filter((_, j) => j !== i))} aria-label="Bỏ ảnh" className="p-1 hover:text-[#dc2626]"><X size={14} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex justify-end">
            <Button icon={<Download size={16} />} loading={busy} disabled={scans.length < need} onClick={download}>Tải về {n} trang lẻ (.zip)</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
