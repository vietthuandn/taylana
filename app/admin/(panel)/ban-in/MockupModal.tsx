"use client";
/* Bàn in → "Xem mockup" của 1 đơn: dùng lại bộ ghép cảnh mẫu hệ thống (lib/mockup/system — như trang Xem Mockup) với ảnh của
   đơn (lấy từ máy, IndexedDB): 3 bố cục Lưới · Chồng · Một (+ chọn món) và các màu nền. Không có 3D. */
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { saveBlob, saveZip } from "@/lib/imageTools";
import { Button } from "@/components/admin/ui";
import { GRADIENTS, paintBackground, type Gradient } from "@/lib/mockup/backgrounds";
import { defaultGlass } from "@/lib/mockup/types";
import { itemsOf, renderSystem, type SystemArrange, type SystemInput, type SystemItem } from "@/lib/mockup/system/compose";
import { loadSprites } from "@/lib/mockup/system/sprites";
import { fileKey, getFile } from "@/lib/printShop/files";
import type { Adj, Item, Order, Pack } from "@/lib/printShop/types";
import { croppedCanvas } from "@/lib/printShop/img";
import { cx } from "@/components/admin/styles";

const ARR: [SystemArrange, string][] = [["grid", "Lưới"], ["stack", "Chồng"], ["single", "Một món"], ["tilt", "Nghiêng"], ["tiltBack", "Nghiêng sau"]];
const ITEM: Record<SystemItem, string> = { closed: "Hộp đóng", open: "Hộp mở", openEmpty: "Hộp mở, không đĩa", back: "Mặt sau", booklet: "Booklet", disc: "Mặt đĩa" };
type Img = HTMLImageElement;

/** ảnh của ô (đã xoay theo Bàn in) → canvas dùng như ảnh cho bộ ghép cảnh */
async function imgOf(batch: string, order: string, slot: string, rot: number, adj?: Adj | null): Promise<Img | undefined> {
  const f = await getFile(fileKey(batch, order, slot)).catch(() => undefined);
  if (!f) return undefined;
  // đã căn chỉnh (kéo / phóng) → dùng đúng phần đã cắt như bản in
  if (adj) { const base = slot.replace(/^p\d+:/, ""), [w, h] = base.startsWith("b") ? [150, 117] : [120, 120]; return (await croppedCanvas(f.blob, w, h, rot, adj).catch(() => undefined)) as unknown as Img | undefined; }
  const b = await createImageBitmap(f.blob).catch(() => null);
  if (!b) return undefined;
  const k = Math.min(1, 1600 / Math.max(b.width, b.height)), sw = rot % 180 !== 0;
  const w = Math.round(b.width * k), h = Math.round(b.height * k);
  const c = document.createElement("canvas"); c.width = sw ? h : w; c.height = sw ? w : h;
  const x = c.getContext("2d")!; x.translate(c.width / 2, c.height / 2); x.rotate((rot * Math.PI) / 180); x.drawImage(b, -w / 2, -h / 2, w, h); b.close();
  return c as unknown as Img;
}

export function MockupModal({ o, pack, pre = "", batchId, items, onClose }: { o: Order; pack: Pack | null; pre?: string; batchId: string; items: Item[]; onClose: () => void }) {
  const [input, setInput] = useState<SystemInput | null>(null);
  const [arrange, setArrange] = useState<SystemArrange>("grid");
  const [single, setSingle] = useState<SystemItem>("closed");
  const [bg, setBg] = useState<Gradient>(GRADIENTS[0]);
  const [url, setUrl] = useState("");
  useEffect(() => {
    (async () => {
      const get = (k: string) => { const s = pre + k, it = items.find((i) => i.slot === s); return it ? imgOf(batchId, o.id, s, it.rot, it.adj) : Promise.resolve(undefined); };
      const front = pack?.front ?? 0;
      const pages = front >= 4 ? await Promise.all(Array.from({ length: front }, (_, i) => get(`f${i + 1}`))) : [];
      const [f1, f2, b1, b2, d] = await Promise.all([get("f1"), get("f2"), get("b1"), get("b2"), get("d")]);
      setInput({ pack: front >= 4 ? "booklet" : front === 2 ? "combo2" : (pack?.back ?? 0) > 0 ? "combo1" : "box", frontOut: front ? f1 ?? null : undefined,
        // giống trang Lên mockup: gói 1 mặt → mặt trong là giấy trắng (null) · không có giấy → undefined (nhựa trong)
        frontIn: front >= 4 ? pages[front - 1] ?? null : front >= 2 ? f2 ?? null : front ? null : undefined,
        backOut: (pack?.back ?? 0) ? b1 ?? null : undefined, backIn: (pack?.back ?? 0) >= 2 ? b2 ?? null : (pack?.back ?? 0) ? null : undefined, disc: d, pages });
    })();
  }, [batchId, o.id, pack, items, pre]);
  useEffect(() => {
    if (!input) return;
    let off = false;
    (async () => {
      await loadSprites();
      if (off) return;
      const c = renderSystem(1200, input, { arrange, single, seed: 1, tray: "clear", glass: defaultGlass }, (ctx, w, h) => paintBackground(ctx, w, h, { kind: "gradient", g: bg }));
      if (!off) setUrl(c.toDataURL("image/jpeg", 0.9));
    })();
    return () => { off = true; };
  }, [input, arrange, single, bg]);
  // tải về (2400 px, JPG): kiểu đang xem · hoặc tất cả kiểu (.zip) để gửi khách
  const [busy, setBusy] = useState("");
  const shot = (a: SystemArrange, sg: SystemItem) => new Promise<Blob>((res, rej) => renderSystem(2400, input!, { arrange: a, single: sg, seed: 1, tray: "clear", glass: defaultGlass }, (ctx, w, h) => paintBackground(ctx, w, h, { kind: "gradient", g: bg })).toBlob((b) => (b ? res(b) : rej(new Error("Không xuất được ảnh"))), "image/jpeg", 0.92));
  const base = `Mockup-${o.seq}-${(o.username || o.order_code || "don").replace(/[^\w-]+/g, "-")}`;
  async function downloadOne() {
    if (!input) return; setBusy("one");
    try { await loadSprites(); saveBlob(await shot(arrange, single), `${base}${arrange === "single" ? `-${single}` : `-${arrange}`}.jpg`); } finally { setBusy(""); }
  }
  async function downloadAll() {
    if (!input) return; setBusy("all");
    try {
      await loadSprites();
      const files = [{ name: `${base}-luoi.jpg`, blob: await shot("grid", single) }, { name: `${base}-chong.jpg`, blob: await shot("stack", single) },
        { name: `${base}-nghieng.jpg`, blob: await shot("tilt", single) }, { name: `${base}-nghieng-sau.jpg`, blob: await shot("tiltBack", single) }];
      for (const k of itemsOf(input)) files.push({ name: `${base}-${k}.jpg`, blob: await shot("single", k) });
      await saveZip(files, `${base}.zip`);
    } finally { setBusy(""); }
  }
  const chip = (on: boolean) => cx("h-8 rounded-full border px-3 text-[13px] font-medium", on ? "border-[#ff5fa2] bg-[#fff0f6] text-[#ff5fa2]" : "border-[#e5e5e7] text-[#52525b] hover:border-[#a1a1aa]");
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-[760px] rounded-[14px] bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center gap-2">
          <p className="text-[15px] font-semibold">Mockup · #{o.seq} {o.username}</p>
          <span className="text-[12px] text-[#a1a1aa]">{pack?.name}</span>
          <button type="button" onClick={onClose} className="ml-auto grid h-8 w-8 place-items-center rounded-[6px] hover:bg-[#f4f4f5]" aria-label="Đóng"><X size={16} /></button>
        </div>
        <div className="flex aspect-square max-h-[62dvh] w-full items-center justify-center overflow-hidden rounded-[10px] bg-[#f4f4f5]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} alt="Mockup" className="h-full w-full object-contain" /> : <span className="text-[13px] text-[#a1a1aa]">Đang dựng mockup…</span>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {ARR.map(([k, l]) => <button key={k} type="button" onClick={() => setArrange(k)} className={chip(arrange === k)}>{l}</button>)}
          {arrange === "single" && input && <span className="ml-2 flex flex-wrap gap-1.5">{itemsOf(input).map((k) => <button key={k} type="button" onClick={() => setSingle(k)} className={chip(single === k)}>{ITEM[k]}</button>)}</span>}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {GRADIENTS.map((g) => <button key={g.id} type="button" onClick={() => setBg(g)} title={g.name} aria-label={g.name} className={cx("h-8 w-8 rounded-full border-2", bg.id === g.id ? "border-[#ff5fa2]" : "border-white ring-1 ring-[#e5e5e7]")} style={{ background: `linear-gradient(${g.angle}deg, ${g.stops.join(", ")})` }} />)}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="mr-auto text-[12px] text-[#a1a1aa]">Ô chưa có ảnh hiện trống trên mockup.</p>
          <Button variant="secondary" size="sm" icon={<Download size={14} />} loading={busy === "all"} disabled={!input || !!busy} onClick={downloadAll}>Tải tất cả kiểu (.zip)</Button>
          <Button size="sm" icon={<Download size={14} />} loading={busy === "one"} disabled={!input || !!busy} onClick={downloadOne}>Tải ảnh này</Button>
        </div>
      </div>
    </div>
  );
}
