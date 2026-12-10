"use client";

/* Ảnh hộp CD thật cho Mẫu hệ thống (Auto): sprite cắt từ public/mockup/system/cd-sheet.png bằng scripts/slice-cd-sheet.mjs.
   Toạ độ (0..1 trong từng sprite) đọc từ sheet.json. Ảnh khách vẽ vào các ô trong suốt rồi sprite vẽ ĐÈ lên. */
import { coverCrop } from "@/lib/mockup/coverCrop";
import { BACK_H_CM, BACK_SPINE_CM, BACK_W_CM } from "@/lib/cdSpecs";
import type { GlassSettings } from "@/lib/mockup/types";

type Rect = { x0: number; y0: number; x1: number; y1: number };
type DiscGeo = { cx: number; cy: number; r: number; printIn: number; hub: number };
export type Sheet = {
  closed: { width: number; height: number; case: Rect; cover: Rect };
  open: { width: number; height: number; case: Rect; lid: Rect; tray: Rect; disc: DiscGeo };
  disc: { width: number; height: number } & DiscGeo;
};
export type Sprites = { sheet: Sheet; closed: HTMLImageElement; open: HTMLImageElement; disc: HTMLImageElement };
type Src = HTMLImageElement | null | undefined;

const BASE = "/mockup/system/";
let loading: Promise<Sprites | null> | null = null;
let ready: Sprites | null = null;
const img = (u: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
/** Tải sprite 1 lần (lỗi → null, bộ vẽ quay về hộp tự vẽ bằng code) */
export function loadSprites() {
  if (!loading) loading = Promise.all([fetch(`${BASE}sheet.json`).then((r) => r.json()), img(`${BASE}closed.png`), img(`${BASE}open.png`), img(`${BASE}disc.png`)])
    .then(([sheet, closed, open, disc]) => (ready = { sheet, closed, open, disc }))
    .catch(() => null);
  return loading;
}
export const sprites = () => ready;

// ---------- tiện ích (đơn vị px của canvas đầu ra) ----------
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const x = c.getContext("2d")!; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; return { c, x }; };
const R = (r: Rect, W: number, H: number) => ({ x: r.x0 * W, y: r.y0 * H, w: (r.x1 - r.x0) * W, h: (r.y1 - r.y0) * H });
const flipRect = (r: Rect): Rect => ({ x0: 1 - r.x1, y0: r.y0, x1: 1 - r.x0, y1: r.y1 });
const NUDGE = 2; // nới ô bìa 2px mỗi cạnh (phần thừa nằm dưới nhựa)

// Bìa 12 × 12 (phủ kín ô)
function cover(x: CanvasRenderingContext2D, im: Src, r: { x: number; y: number; w: number; h: number }) {
  const n = NUDGE;
  if (im === undefined) { x.fillStyle = "rgba(255,255,255,0.04)"; x.fillRect(r.x, r.y, r.w, r.h); return; } // không có bìa: nhựa hơi đục
  if (!im) { x.fillStyle = "#fbfbfa"; x.fillRect(r.x - n, r.y - n, r.w + n * 2, r.h + n * 2); return; }
  x.drawImage(coverCrop(im, (r.w + n * 2) / (r.h + n * 2), 2400), r.x - n, r.y - n, r.w + n * 2, r.h + n * 2);
}
// Tray card 15 × 11.7: phủ kín ô theo đúng tỉ lệ ảnh (không méo), phần dư 2 bên (gáy) nằm dưới mép nhựa
function card(x: CanvasRenderingContext2D, im: Src, r: { x: number; y: number; w: number; h: number }) {
  x.fillStyle = "rgba(255,255,255,0.04)"; x.fillRect(r.x, r.y, r.w, r.h);
  if (im === undefined) return;
  const n = NUDGE, X = r.x - n, Y = r.y - n, w = r.w + n * 2, h = r.h + n * 2;
  if (!im) { x.fillStyle = "#fbfbfa"; x.fillRect(X, Y, w, h); return; }
  const ar = BACK_W_CM / BACK_H_CM, sc = Math.max(w / ar, h); // cao của tray card khi phủ kín ô
  const ch = sc, cw = ch * ar;
  x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
  x.drawImage(coverCrop(im, ar, 2400), X + w / 2 - cw / 2, Y + h / 2 - ch / 2, cw, ch);
  x.restore();
}
// Mặt đĩa: ảnh khách cắt vành khuyên (lỗ in 2,3 cm trên đĩa 12 cm → bán kính ngoài − 1.5%), che luôn vòng hub đen của PNG,
// giữ viền ngoài, phủ highlight cầu vồng mờ
const HOLE_RATIO = 2.3 / 12;
// tâm đĩa trong sheet.json đã đo lại theo lỗ giữa + mép đĩa của PNG (không còn lệch)
const HOLE_DY = 0;
/** mặt đĩa CÓ ảnh (vẽ hoàn toàn bằng code, không dùng đĩa PNG): ảnh phủ tới sát mép, chừa 1 vành nhựa trong ~0,75 mm ở mép ngoài
    + vòng nhựa trong quanh lỗ (như đĩa thật), lỗ giữa để trống (thấy phía sau) */
function paintDisc(x: CanvasRenderingContext2D, im: HTMLImageElement, cx: number, cy: number, r: number) {
  const rHole = r * 0.125, rClear = r * HOLE_RATIO, rArt = r * 0.9875, TAU = Math.PI * 2;
  x.save();
  x.beginPath(); x.arc(cx, cy, rArt, 0, TAU); x.arc(cx, cy, rClear, 0, TAU, true); x.clip("evenodd");
  x.drawImage(coverCrop(im, 1, 2400), cx - r, cy - r, r * 2, r * 2);
  const sh = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); // ánh sáng nhẹ trên mặt in
  sh.addColorStop(0, "rgba(255,255,255,0.14)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,0.06)");
  x.fillStyle = sh; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.restore();
  const ring = (a: number, b: number, alpha: number) => { x.beginPath(); x.arc(cx, cy, b, 0, TAU); x.arc(cx, cy, a, 0, TAU, true); x.fillStyle = `rgba(236,241,248,${alpha})`; x.fill("evenodd"); };
  ring(rArt, r, 0.32); ring(rHole, rClear, 0.38); // vành nhựa trong ngoài + quanh lỗ
  const line = (rr: number, c: string, w: number) => { x.lineWidth = Math.max(0.6, w); x.strokeStyle = c; x.beginPath(); x.arc(cx, cy, rr, 0, TAU); x.stroke(); };
  line(r - 0.6, "rgba(255,255,255,0.95)", r * 0.008); line(r, "rgba(0,0,0,0.18)", r * 0.004);
  line(rArt, "rgba(255,255,255,0.55)", r * 0.004); line(rClear, "rgba(255,255,255,0.6)", r * 0.004);
  line(r * 0.16, "rgba(0,0,0,0.1)", r * 0.004); line(rHole, "rgba(0,0,0,0.25)", r * 0.006);
}
function printDisc(x: CanvasRenderingContext2D, im: Src, cx: number, cy: number, r: number, _rIn: number, sp: Sprites) {
  const rIn = r * HOLE_RATIO, hy = cy + r * HOLE_DY, off = Math.abs(r * HOLE_DY);
  const hubOut = sp.sheet.disc.printIn / sp.sheet.disc.r * r + 1; // mép ngoài vòng hub xám đậm của PNG
  if (!im) {
    // chưa có ảnh: giữ đĩa bạc của PNG, chỉ phủ vòng hub đen bằng màu bạc nhạt
    const g = x.createRadialGradient(cx, hy, rIn, cx, hy, hubOut);
    g.addColorStop(0, "#e6e8ec"); g.addColorStop(1, "#cfd3da");
    x.beginPath(); x.arc(cx, hy, hubOut, 0, Math.PI * 2); x.arc(cx, hy, rIn, 0, Math.PI * 2, true);
    x.fillStyle = g; x.fill("evenodd");
    return;
  }
  x.save();
  x.beginPath(); x.arc(cx, cy, r * 0.985, 0, Math.PI * 2); x.arc(cx, hy, rIn, 0, Math.PI * 2, true); x.clip("evenodd");
  const R2 = r + off;
  x.drawImage(coverCrop(im, 1, 2400), cx - R2, hy - R2, R2 * 2, R2 * 2);
  const d = sp.sheet.disc, k = r / (d.r * d.width);
  x.globalAlpha = 0.12; x.globalCompositeOperation = "screen";
  x.drawImage(sp.disc, cx - d.cx * d.width * k, cy - d.cy * d.height * k, d.width * k, d.height * k);
  x.restore();
}
// lớp kính (cùng cài đặt với mẫu khung), cắt theo thân hộp
function glass(x: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, g: GlassSettings) {
  const k = Math.max(0, Math.min(100, g.strength)) / 100;
  if (!k) return;
  x.save();
  x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip();
  x.translate(r.x + r.w / 2, r.y + r.h / 2); x.rotate((g.angle * Math.PI) / 180);
  const d = Math.hypot(r.w, r.h), band = d * 0.32;
  const lg = x.createLinearGradient(-band, 0, band, 0);
  lg.addColorStop(0, "rgba(255,255,255,0)"); lg.addColorStop(0.5, `rgba(255,255,255,${0.1 + 0.1 * k})`); lg.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = lg; x.fillRect(-d * 0.15 - band, -d, band * 2, d * 2);
  x.restore();
}

export type SpriteOut = { c: HTMLCanvasElement; ax: number; ay: number }; // ax, ay = tâm thân hộp trong canvas (để căn bố cục)
const anchor = (cs: Rect, W: number, H: number) => ({ ax: ((cs.x0 + cs.x1) / 2) * W, ay: ((cs.y0 + cs.y1) / 2) * H });

/** k = px đầu ra / px sprite */
export function spriteClosed(sp: Sprites, k: number, front: Src, backIn: Src, disc: Src, g: GlassSettings): SpriteOut {
  const s = sp.sheet.closed, W = s.width * k, H = s.height * k;
  const { c, x } = canvas(W, H);
  const win = R(s.cover, W, H), cs = R(s.case, W, H);
  // tray card mặt trong kéo sang trái tới hết vùng bản lề (không để trống), bìa trước 12 × 12 đặt lên trên
  // dịch tray card sang phải 1 chút để chữ trên gáy nằm giữa dải bản lề (trước bị lệch trái)
  const behind = { x: cs.x + 7 * k, y: win.y, w: win.x + win.w - (cs.x + 3 * k), h: win.h };
  if (front === undefined) {
    // không có bìa (CD + Hộp): nhựa hơi đục + đĩa CD nằm trong hộp, nhìn xuyên qua nắp
    cover(x, undefined, win);
    const d = sp.sheet.disc, rPx = (60 / mmPerPx(sp, 142)) * k; // đĩa 120 mm
    const dk = rPx / (d.r * d.width), cx = win.x + win.w / 2, cy = win.y + win.h / 2;
    if (disc) paintDisc(x, disc, cx, cy, rPx);
    else { x.drawImage(sp.disc, cx - d.cx * d.width * dk, cy - d.cy * d.height * dk, d.width * dk, d.height * dk); printDisc(x, disc, cx, cy, rPx, 0, sp); }
  }
  else { card(x, backIn, behind); cover(x, front, win); } // bìa trước phủ kín cả ô (kéo sang 2 bên, cắt phủ kín không méo)
  x.drawImage(sp.closed, 0, 0, W, H);
  glass(x, R(s.case, W, H), g);
  return { c, ...anchor(s.case, W, H) };
}
/** Mặt sau: cùng sprite hộp đóng, lật ngang (bản lề bên phải) */
export function spriteBack(sp: Sprites, k: number, back: Src, g: GlassSettings): SpriteOut {
  const s = sp.sheet.closed, W = s.width * k, H = s.height * k;
  const { c, x } = canvas(W, H);
  const cs = flipRect(s.case), win = R(flipRect(s.cover), W, H), cr = R(cs, W, H);
  // tray card mặt ngoài kéo sang phải tới hết vùng bản lề
  const full = { x: win.x, y: win.y, w: cr.x + cr.w - 2 * k - win.x, h: win.h };
  card(x, back, full);
  x.save(); x.translate(W, 0); x.scale(-1, 1); x.drawImage(sp.closed, 0, 0, W, H); x.restore();
  // vùng bản lề bên phải: vẽ lại tray card ĐÈ lên nhựa để ảnh liền mạch, không vạch nào đè lên
  if (back !== undefined) {
    x.save(); x.beginPath(); x.rect(win.x + win.w, full.y - NUDGE, full.x + full.w - (win.x + win.w), full.h + NUDGE * 2); x.clip();
    card(x, back, full);
    x.restore();
  }
  glass(x, R(cs, W, H), g);
  return { c, ...anchor(cs, W, H) };
}
/** khay KHÔNG đĩa: phủ lại vùng đĩa của PNG bằng tray card + nhựa trong, vẽ núm giữ đĩa (CD holder) ở giữa */
function emptyTray(x: CanvasRenderingContext2D, backIn: Src, cardBox: { x: number; y: number; w: number; h: number }, cx: number, cy: number, r: number) {
  const mm = r / 60, hy = cy + r * HOLE_DY; // r = 60 mm (đĩa 12 cm)
  x.save();
  x.beginPath(); x.arc(cx, cy, r * 1.02, 0, Math.PI * 2); x.clip();
  x.fillStyle = "#f3f4f6"; x.fillRect(cx - r * 1.1, cy - r * 1.1, r * 2.2, r * 2.2);
  card(x, backIn, cardBox);
  x.fillStyle = "rgba(236,241,245,0.16)"; x.fillRect(cx - r * 1.1, cy - r * 1.1, r * 2.2, r * 2.2); // tấm khay nhựa trong
  x.restore();
  // gờ tròn của ổ đĩa
  x.lineWidth = Math.max(1, 0.9 * mm); x.strokeStyle = "rgba(255,255,255,0.8)"; x.beginPath(); x.arc(cx, cy, r * 1.0, 0, Math.PI * 2); x.stroke();
  x.lineWidth = Math.max(0.6, 0.35 * mm); x.strokeStyle = "rgba(0,0,0,0.16)"; x.beginPath(); x.arc(cx, cy, r * 1.015, 0, Math.PI * 2); x.stroke();
  // núm giữ đĩa: đế tròn + 12 ngàm + nút giữa nổi
  x.save();
  x.shadowColor = "rgba(0,0,0,0.1)"; x.shadowBlur = 2 * mm; x.shadowOffsetY = 0.6 * mm;
  x.beginPath(); x.arc(cx, hy, 13 * mm, 0, Math.PI * 2); x.fillStyle = "rgba(240,244,248,0.28)"; x.fill(); // nhựa trong: thấy tray card phía dưới
  x.restore();
  x.lineWidth = Math.max(0.5, 0.3 * mm); x.strokeStyle = "rgba(0,0,0,0.18)"; x.beginPath(); x.arc(cx, hy, 13 * mm, 0, Math.PI * 2); x.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    x.save(); x.translate(cx + Math.cos(a) * 8.6 * mm, hy + Math.sin(a) * 8.6 * mm); x.rotate(a);
    x.beginPath(); x.roundRect(-2 * mm, -1.3 * mm, 4 * mm, 2.6 * mm, 0.9 * mm);
    x.fillStyle = "rgba(255,255,255,0.42)"; x.fill(); x.strokeStyle = "rgba(0,0,0,0.16)"; x.stroke();
    x.restore();
  }
  const g = x.createRadialGradient(cx - 2 * mm, hy - 2 * mm, 0.5 * mm, cx, hy, 6.5 * mm);
  g.addColorStop(0, "rgba(255,255,255,0.75)"); g.addColorStop(1, "rgba(217,222,228,0.35)");
  x.beginPath(); x.arc(cx, hy, 6.5 * mm, 0, Math.PI * 2); x.fillStyle = g; x.fill(); x.strokeStyle = "rgba(0,0,0,0.22)"; x.stroke();
}
export function spriteOpen(sp: Sprites, k: number, frontIn: Src, backIn: Src, disc: Src, g: GlassSettings, withDisc = true): SpriteOut {
  const s = sp.sheet.open, W = s.width * k, H = s.height * k;
  const { c, x } = canvas(W, H);
  const lid = R(s.lid, W, H), tray = R(s.tray, W, H);
  cover(x, frontIn, lid);
  // tray card mặt trong kéo sang trái phủ dải bản lề phía KHAY (từ đường giữa bản lề); dải phía nắp để nhựa trong
  const cs = R(s.case, W, H), mid = cs.x + cs.w / 2 + 1 * k;
  // dịch sang phải 1 chút cho gáy (spine) của tray card không bị cắt ở mép bản lề
  const cardBox = { x: mid + 4 * k, y: tray.y, w: tray.x + tray.w - mid, h: tray.h };
  card(x, backIn, cardBox);
  x.drawImage(sp.open, 0, 0, W, H);
  const dcx = s.disc.cx * W, dcy = s.disc.cy * H, dr = s.disc.r * W;
  if (withDisc && disc) {
    // xoá đĩa của PNG, vẽ lại khay phía sau (thấy qua vành trong / lỗ giữa) rồi vẽ mặt đĩa
    x.save(); x.globalCompositeOperation = "destination-out"; x.beginPath(); x.arc(dcx, dcy, dr * 1.02, 0, Math.PI * 2); x.fill(); x.restore();
    emptyTray(x, backIn, cardBox, dcx, dcy, dr);
    paintDisc(x, disc, dcx, dcy, dr);
  }
  else if (withDisc) printDisc(x, disc, dcx, dcy, dr, s.disc.printIn * W, sp);
  else emptyTray(x, backIn, cardBox, s.disc.cx * W, s.disc.cy * H, s.disc.r * W);
  glass(x, R(s.case, W, H), g);
  return { c, ...anchor(s.case, W, H) };
}
export function spriteDisc(sp: Sprites, k: number, disc: Src): SpriteOut {
  const d = sp.sheet.disc, W = d.width * k, H = d.height * k;
  const { c, x } = canvas(W, H);
  if (disc) { paintDisc(x, disc, W / 2, H / 2, d.r * W); return { c, ax: W / 2, ay: H / 2 }; } // có ảnh: vẽ bằng code (vành nhựa trong, không lòi viền PNG)
  x.drawImage(sp.disc, 0, 0, W, H); printDisc(x, disc, d.cx * W, d.cy * H, d.r * W, d.printIn * W, sp);
  return { c, ax: d.cx * W, ay: d.cy * H };
}
/** mm của 1 px sprite: hộp thật rộng 142 mm = chiều rộng thân hộp trong closed.png */
export const mmPerPx = (sp: Sprites, caseMm: number) => caseMm / ((sp.sheet.closed.case.x1 - sp.sheet.closed.case.x0) * sp.sheet.closed.width);
