"use client";
/* Bàn in — tạo PDF in trên trình duyệt (pdf-lib): mỗi tờ giấy = 1 trang PDF đúng khổ (A4 / A5 / A6 / 12 × 12 cm), ảnh 300 DPI
   in ĐÚNG kích thước file khách gửi (không chừa lề, không phóng — trừ mặt trong của bìa trước 2 mặt / bìa sau được phóng nhẹ
   theo hồ sơ in để bù lệch 2 mặt). Vạch cắt chỉ ở mặt trước của tờ: 8 vạch đúng 4 cạnh của hình (nằm ngoài hình), bìa sau mặt
   ngoài thêm 4 vạch gấp gáy (cách cạnh 0,6 cm). Chữ ghi chú 5pt xám ngoài vùng cắt. PDF đặt "in 100%, không co giãn".
   Mặt đĩa: phủ kín hình tròn 12 cm, không khoét lỗ (ngoài hình tròn để trắng). Có lệnh tự mở hộp thoại in khi mở PDF. */
import { PDFDocument, PrintScaling, rgb } from "pdf-lib";
import { BACK_SPINE_MM } from "@/lib/print";
import type { Piece, Profile, Sheet } from "./layout";
import type { Adj } from "./types";

export type ImgSrc = (orderId: string, slot: string) => Promise<{ blob: Blob; rot: number; adj?: Adj | null } | null>;
const MM = 72 / 25.4, DPI = 300, pxOf = (mm: number) => Math.max(1, Math.round((mm / 25.4) * DPI));
const bmpCache = new Map<string, Promise<ImageBitmap | null>>();
async function bitmap(key: string, blob: Blob) {
  let p = bmpCache.get(key);
  if (!p) { p = createImageBitmap(blob).catch(() => null); bmpCache.set(key, p); if (bmpCache.size > 40) bmpCache.delete(bmpCache.keys().next().value!); }
  return p;
}
/** vẽ ảnh phủ kín (cover) vào khung W × H px, xoay rot (độ), căn chỉnh adj (phóng ≥ 1 + dịch, luôn phủ kín khung) — dùng chung cho xem trước + in */
export function drawAdj(x: CanvasRenderingContext2D, bmp: CanvasImageSource & { width: number; height: number }, W: number, H: number, rot: number, adj?: Adj | null) {
  const e = Math.max(0, Math.min(0.15, adj?.e ?? 0));
  if (e > 0) {
    // "Mở rộng lề": vẽ ảnh đã căn vào khung phụ rồi thu nhỏ vào trong; 4 dải lề + 4 góc lấp bằng ẢNH PHẢN CHIẾU của mép tương ứng
    const C = document.createElement("canvas"); C.width = W; C.height = H;
    drawAdj(C.getContext("2d")!, bmp, W, H, rot, { ...adj!, e: 0 });
    const ex = Math.round(e * W), ey = Math.round(e * W), iw = W - ex * 2, ih = H - ey * 2, sx = W / iw, sy = H / ih;
    const sw = ex * sx, sh = ey * sy; // bề rộng vùng nguồn tương ứng 1 dải lề
    x.save(); x.imageSmoothingQuality = "high";
    x.drawImage(C, ex, ey, iw, ih);
    const flip = (sxx: number, syy: number, sww: number, shh: number, dx: number, dy: number, dw: number, dh: number, fx: boolean, fy: boolean) => {
      x.save(); x.translate(dx + (fx ? dw : 0), dy + (fy ? dh : 0)); x.scale(fx ? -1 : 1, fy ? -1 : 1); x.drawImage(C, sxx, syy, sww, shh, 0, 0, dw, dh); x.restore();
    };
    flip(0, 0, sw, H, 0, ey, ex, ih, true, false); // trái
    flip(W - sw, 0, sw, H, W - ex, ey, ex, ih, true, false); // phải
    flip(0, 0, W, sh, ex, 0, iw, ey, false, true); // trên
    flip(0, H - sh, W, sh, ex, H - ey, iw, ey, false, true); // dưới
    flip(0, 0, sw, sh, 0, 0, ex, ey, true, true); flip(W - sw, 0, sw, sh, W - ex, 0, ex, ey, true, true); // 2 góc trên
    flip(0, H - sh, sw, sh, 0, H - ey, ex, ey, true, true); flip(W - sw, H - sh, sw, sh, W - ex, H - ey, ex, ey, true, true); // 2 góc dưới
    x.restore();
    return;
  }
  const swap = (((rot % 360) + 360) / 90) % 2 === 1, bw = swap ? bmp.height : bmp.width, bh = swap ? bmp.width : bmp.height;
  const z = Math.max(1, adj?.z ?? 1), k = Math.max(W / bw, H / bh) * z;
  const mx = (bw * k - W) / 2, my = (bh * k - H) / 2;
  const dx = Math.max(-mx, Math.min(mx, (adj?.x ?? 0) * W)), dy = Math.max(-my, Math.min(my, (adj?.y ?? 0) * H));
  x.save(); x.translate(W / 2 + dx, H / 2 + dy); x.rotate((rot * Math.PI) / 180);
  x.imageSmoothingQuality = "high"; x.drawImage(bmp, (-bmp.width * k) / 2, (-bmp.height * k) / 2, bmp.width * k, bmp.height * k);
  x.restore();
}
/** vẽ ảnh phủ kín (cover) vào khung w × h mm, có xoay (độ) + căn chỉnh của admin */
async function paint(src: { blob: Blob; rot: number; adj?: Adj | null }, key: string, w: number, h: number, rot: number, disc: boolean, scale = 1) {
  const bmp = await bitmap(`${key}@${src.blob.size}`, src.blob);
  const W = Math.max(1, Math.round(pxOf(w) * scale)), H = Math.max(1, Math.round(pxOf(h) * scale));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!; x.fillStyle = "#ffffff"; x.fillRect(0, 0, W, H);
  if (bmp) {
    // mặt sau xoay 180° (rot): dịch cũng đảo chiều để giữ đúng chỗ đã căn
    const a = src.adj && rot % 360 === 180 ? { ...src.adj, x: -src.adj.x, y: -src.adj.y } : src.adj;
    drawAdj(x, bmp, W, H, src.rot + rot, a);
  }
  if (disc) { x.globalCompositeOperation = "destination-in"; x.beginPath(); x.arc(W / 2, H / 2, Math.min(W, H) / 2, 0, Math.PI * 2); x.fill(); x.globalCompositeOperation = "destination-over"; x.fillStyle = "#ffffff"; x.fillRect(0, 0, W, H); }
  return c;
}
const jpg = (c: HTMLCanvasElement) => new Promise<Uint8Array>((res, rej) => c.toBlob(async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error("Không xuất được ảnh"))), "image/jpeg", 0.95));
const png = (c: HTMLCanvasElement) => new Promise<Uint8Array>((res, rej) => c.toBlob(async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error("Không xuất được ảnh"))), "image/png"));
/** chữ ghi chú 5pt (ảnh PNG nền trong, không cần nhúng font tiếng Việt) */
function labelCanvas(t: string) {
  const px = 42, c = document.createElement("canvas"), x = c.getContext("2d")!;
  x.font = `${px}px "Be Vietnam Pro", Arial, sans-serif`;
  c.width = Math.ceil(x.measureText(t).width) + 8; c.height = Math.round(px * 1.3);
  x.font = `${px}px "Be Vietnam Pro", Arial, sans-serif`; x.fillStyle = "#6b7280"; x.textBaseline = "top"; x.fillText(t, 4, px * 0.1);
  return c;
}
/** khung ảnh của từng nội dung trên tờ (mm), mở rộng lề tràn ở các mép ngoài của vật in */
export function boxes(pl: { piece: Piece; side: number; x: number; y: number; rot180: boolean }, bleed: number, innerGrow = 0) {
  const p = pl.piece, disc = p.group === "disc";
  // mặt trong (mặt 2) của bìa trước 2 mặt / bìa sau: phóng nhẹ mỗi cạnh để bù lệch khi in 2 mặt
  const grow = pl.side === 1 && (p.group === "front" || p.group === "back") ? innerGrow : 0;
  const b = disc ? 0 : bleed + grow;
  return (p.sides[pl.side] ?? []).map((c) => {
    const cx = pl.rot180 ? p.w - c.x - c.w : c.x;
    const L = cx <= 0.01 ? b : 0, R = cx + c.w >= p.w - 0.01 ? b : 0;
    return { slot: c.slot, x: pl.x + cx - L, y: pl.y - b, w: c.w + L + R, h: p.h + b * 2 };
  });
}

export async function buildPdf(sheets: Sheet[], pr: Profile, src: ImgSrc, o: { autoprint?: boolean; onProgress?: (d: number, t: number) => void } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle("Taylana — Bàn in"); doc.setCreator("Taylana");
  for (const [i, s] of sheets.entries()) {
    o.onProgress?.(i, sheets.length);
    const page = doc.addPage([s.pw * MM, s.ph * MM]);
    const Y = (y: number, h: number) => (s.ph - y - h) * MM;
    for (const pl of s.places) {
      const disc = pl.piece.group === "disc";
      for (const bx of boxes(pl, pr.bleed, pr.innerGrow)) {
        const img = await src(pl.piece.order.id, bx.slot);
        if (!img) continue;
        const c = await paint(img, `${pl.piece.order.id}/${bx.slot}`, bx.w, bx.h, pl.rot180 ? 180 : 0, disc);
        const e = await doc.embedJpg(await jpg(c));
        page.drawImage(e, { x: bx.x * MM, y: Y(bx.y, bx.h), width: bx.w * MM, height: bx.h * MM });
      }
      if (disc) continue;
      const { x, y } = pl, w = pl.piece.w, h = pl.piece.h, b = pr.bleed;
      // vạch cắt — chỉ ở mặt trước của tờ: 8 vạch nằm trên đúng 4 cạnh của hình, kéo ra ngoài hình (cách góc 1 mm, dài 5 mm)
      if (pr.marks && pl.side === 0 && pl.piece.marks !== false) {
        const L = 5, g = 1, line = (x1: number, y1: number, x2: number, y2: number) => page.drawLine({ start: { x: x1 * MM, y: (s.ph - y1) * MM }, end: { x: x2 * MM, y: (s.ph - y2) * MM }, thickness: 0.25, color: rgb(0, 0, 0) });
        for (const [cx, sx] of [[x, -1], [x + w, 1]] as const) for (const [cy, sy] of [[y, -1], [y + h, 1]] as const) {
          line(cx + sx * g, cy, cx + sx * (g + L), cy);
          line(cx, cy + sy * g, cx, cy + sy * (g + L));
        }
        // bìa sau mặt ngoài: 4 vạch gấp gáy, cách cạnh trái / phải 0,6 cm (trên + dưới hình)
        if (pl.piece.group === "back" && Math.abs(w - 150) < 0.5) for (const fx of [x + BACK_SPINE_MM, x + w - BACK_SPINE_MM]) { line(fx, y - g, fx, y - g - L); line(fx, y + h + g, fx, y + h + g + L); }
      }
      // chữ ghi chú 5pt: dưới khung (hết chỗ thì phía trên), ngoài vùng cắt
      // kèm khổ cắt để đo kiểm tra: in đúng 100% thì khoảng giữa các vạch cắt = đúng số này
      const cm = (v: number) => String(+(v / 10).toFixed(2)).replace(".", ",");
      const t = labelCanvas(`#${pl.piece.order.seq} ${pl.piece.order.username || pl.piece.order.order_code} · ${pl.piece.label}${pl.side ? " · mặt sau" : ""} · ${cm(w)} × ${cm(h)} cm`);
      const th = 2.2, tw = (t.width / t.height) * th;
      let ly = y + h + b + 7; // dưới vạch cắt
      if (ly + th > s.ph - 1) ly = Math.max(0.5, y - b - 7 - th);
      const lx = Math.min(Math.max(0.5, x), s.pw - tw - 0.5);
      page.drawImage(await doc.embedPng(await png(t)), { x: lx * MM, y: Y(ly, th), width: tw * MM, height: th * MM });
    }
  }
  doc.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None); // in 100% (không "vừa trang")
  if (o.autoprint) doc.addJavaScript("print", "this.print({bUI: true, bSilent: false, bShrinkToFit: false});");
  o.onProgress?.(sheets.length, sheets.length);
  return doc.save();
}
/** dựng nguyên 1 tờ thành ảnh đúng khổ giấy (dpi) — giống hệt trang PDF: ảnh + vạch cắt + vạch gấp + chữ ghi chú.
   App Windows in thẳng ảnh này ra máy in (không lề, 100%). */
export async function renderSheet(s: Sheet, pr: Profile, src: ImgSrc, dpi = 300) {
  const k = dpi / 25.4, c = document.createElement("canvas");
  c.width = Math.round(s.pw * k); c.height = Math.round(s.ph * k);
  const x = c.getContext("2d")!; x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height);
  for (const pl of s.places) {
    const disc = pl.piece.group === "disc";
    for (const bx of boxes(pl, pr.bleed, pr.innerGrow)) {
      const img = await src(pl.piece.order.id, bx.slot);
      if (!img) continue;
      const p = await paint(img, `${pl.piece.order.id}/${bx.slot}`, bx.w, bx.h, pl.rot180 ? 180 : 0, disc, dpi / DPI);
      x.drawImage(p, bx.x * k, bx.y * k, bx.w * k, bx.h * k);
    }
    if (disc) continue;
    const { x: px, y: py } = pl, w = pl.piece.w, h = pl.piece.h, b = pr.bleed;
    if (pr.marks && pl.side === 0 && pl.piece.marks !== false) {
      const L = 5, g = 1;
      x.strokeStyle = "#000"; x.lineWidth = Math.max(1, 0.09 * k);
      const line = (x1: number, y1: number, x2: number, y2: number) => { x.beginPath(); x.moveTo(x1 * k, y1 * k); x.lineTo(x2 * k, y2 * k); x.stroke(); };
      for (const [cx, sx] of [[px, -1], [px + w, 1]] as const) for (const [cy, sy] of [[py, -1], [py + h, 1]] as const) { line(cx + sx * g, cy, cx + sx * (g + L), cy); line(cx, cy + sy * g, cx, cy + sy * (g + L)); }
      if (pl.piece.group === "back" && Math.abs(w - 150) < 0.5) for (const fx of [px + BACK_SPINE_MM, px + w - BACK_SPINE_MM]) { line(fx, py - g, fx, py - g - L); line(fx, py + h + g, fx, py + h + g + L); }
    }
    const cm = (v: number) => String(+(v / 10).toFixed(2)).replace(".", ",");
    const t = labelCanvas(`#${pl.piece.order.seq} ${pl.piece.order.username || pl.piece.order.order_code} · ${pl.piece.label}${pl.side ? " · mặt sau" : ""} · ${cm(w)} × ${cm(h)} cm`);
    const th = 2.2, tw = (t.width / t.height) * th;
    let ly = py + h + b + 7;
    if (ly + th > s.ph - 1) ly = Math.max(0.5, py - b - 7 - th);
    const lx = Math.min(Math.max(0.5, px), s.pw - tw - 0.5);
    x.drawImage(t, lx * k, ly * k, tw * k, th * k);
  }
  return c;
}
/** khung bao nội dung trên tờ (mm) — để báo vùng in: nội dung gần mép giấy hơn lề máy in thì có thể bị cắt */
export function contentBox(s: Sheet, pr: Profile) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pl of s.places) for (const b of boxes(pl, pr.bleed, pr.innerGrow)) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
/** ảnh thu nhỏ 1 tờ (xem trước trong hàng đợi) */
export async function previewSheet(s: Sheet, pr: Profile, src: ImgSrc, wPx = 220) {
  const k = wPx / s.pw, c = document.createElement("canvas"); c.width = wPx; c.height = Math.round(s.ph * k);
  const x = c.getContext("2d")!; x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height);
  for (const pl of s.places) for (const bx of boxes(pl, pr.bleed, pr.innerGrow)) {
    const img = await src(pl.piece.order.id, bx.slot);
    if (!img) { x.fillStyle = "#fee2e2"; x.fillRect(bx.x * k, bx.y * k, bx.w * k, bx.h * k); continue; }
    const p = await paint(img, `${pl.piece.order.id}/${bx.slot}`, bx.w, bx.h, pl.rot180 ? 180 : 0, pl.piece.group === "disc", 0.12);
    x.drawImage(p, bx.x * k, bx.y * k, bx.w * k, bx.h * k);
  }
  x.strokeStyle = "#e4e4e7"; x.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
  return c.toDataURL("image/jpeg", 0.8);
}
/** mở PDF ở tab mới (tự gọi lệnh in) */
export function openPdf(bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const w = window.open(url, "_blank");
  if (!w) { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.click(); }
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
}
export function downloadPdf(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
