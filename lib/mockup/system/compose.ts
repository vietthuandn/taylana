"use client";

/* Mẫu hệ thống — ghép cảnh: bố cục tự động theo gói (Lưới · Xếp chồng · Một món), bóng đổ 2 lớp, grain 3%.
   Canvas vuông, đồ vật căn giữa, lề ~10%, cùng 1 tỉ lệ px/mm. Xoay nhẹ −4°…4° cố định theo seed.
   Mỗi đồ vật vẽ sẵn 1 lần ra canvas phụ (cache theo ảnh + tỉ lệ), chỉ vẽ lại khi ảnh tương ứng đổi. */
import type { GlassSettings, TrayStyle } from "@/lib/mockup/types";
import { CARD_H, CARD_SPINE, CARD_W, CASE_H, CASE_W, COVER, DISC_R, drawBack, drawClosed, drawDisc, drawFan, drawOpen, drawSpread, idOf, type Src } from "./objects";
import { coverCrop } from "@/lib/mockup/coverCrop";
import { mmPerPx, spriteBack, spriteClosed, spriteDisc, spriteOpen, sprites, type SpriteOut } from "./sprites";

export type SystemPack = "box" | "combo1" | "combo2" | "booklet";
export type SystemArrange = "grid" | "stack" | "single" | "tilt" | "tiltBack"; // tilt = hộp đứng nghiêng thấy gáy trái · tiltBack = mặt sau + gáy phải
export type SystemItem = "closed" | "open" | "openEmpty" | "back" | "booklet" | "disc"; // openEmpty = hộp mở, không đĩa (thấy núm giữ đĩa)
export type SystemInput = {
  pack: SystemPack; frontOut?: Src; frontIn?: Src; backOut?: Src; backIn?: Src; disc?: Src; pages: Src[];
};
export type SystemOptions = { arrange: SystemArrange; single: SystemItem; seed: number; tray: TrayStyle; glass: GlassSettings };

/** Các món có trong gói (cho chip "Một món") */
export function itemsOf(inp: SystemInput): SystemItem[] {
  const out: SystemItem[] = ["closed", "open", "openEmpty"];
  if (inp.pack !== "box") out.push("back");
  if (inp.pack === "booklet") out.push("booklet");
  out.push("disc");
  return out;
}

// số ngẫu nhiên cố định theo seed
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Kind = "closed" | "open" | "openBare" | "back" | "spread" | "fan" | "disc";
const DRAWN: Record<Kind, [number, number]> = {
  closed: [CASE_W, CASE_H], open: [CASE_W * 2, CASE_H], openBare: [CASE_W * 2, CASE_H], back: [CASE_W, CASE_H],
  spread: [COVER * 2, COVER + 4], fan: [COVER * 1.5, COVER * 1.32], disc: [DISC_R * 2, DISC_R * 2],
};
// kích thước (mm) dùng để sắp bố cục: theo thân hộp trong ảnh PNG thật (đã tải) hoặc hộp vẽ bằng code
function sizeOf(kind: Kind): [number, number] {
  const sp = sprites();
  if (!sp || kind === "spread" || kind === "fan") return DRAWN[kind];
  const m = mmPerPx(sp, CASE_W), sh = sp.sheet;
  const cw = (r: { x0: number; x1: number }, W: number) => (r.x1 - r.x0) * W * m, chh = (r: { y0: number; y1: number }, H: number) => (r.y1 - r.y0) * H * m;
  if (kind === "closed" || kind === "back") return [cw(sh.closed.case, sh.closed.width), chh(sh.closed.case, sh.closed.height)];
  if (kind === "disc") return [sh.disc.r * 2 * sh.disc.width * m, sh.disc.r * 2 * sh.disc.width * m];
  return [cw(sh.open.case, sh.open.width), chh(sh.open.case, sh.open.height)];
}
// đồ vật đặt trong cảnh (đơn vị mm, tâm so với tâm cảnh)
type Placed = { kind: Kind; x: number; y: number; rot: number };

// ---------- cache canvas từng đồ vật ----------
const cache = new Map<string, SpriteOut>();
const centered = (c: HTMLCanvasElement): SpriteOut => ({ c, ax: c.width / 2, ay: c.height / 2 });
function objectCanvas(kind: Kind, s: number, inp: SystemInput, o: SystemOptions): SpriteOut {
  const g = `${o.glass.strength}|${o.glass.angle}`;
  const sp = sprites();
  const key = [kind, sp ? "png" : "code", s.toFixed(3), o.tray, g, idOf(inp.frontOut), idOf(inp.frontIn), idOf(inp.backOut), idOf(inp.backIn), idOf(inp.disc), inp.pages.map(idOf).join(",")].join("|");
  let c = cache.get(key);
  if (c) return c;
  // ảnh hộp thật (PNG): phóng theo tỉ lệ chung px/mm — k = px đầu ra / px sprite
  if (sp && kind !== "spread" && kind !== "fan") {
    const k = s * mmPerPx(sp, CASE_W);
    if (kind === "closed") c = spriteClosed(sp, k, inp.frontOut, inp.backIn, inp.disc ?? null, o.glass);
    else if (kind === "back") c = spriteBack(sp, k, inp.backOut, o.glass);
    else if (kind === "disc") c = spriteDisc(sp, k, inp.disc ?? null);
    else c = spriteOpen(sp, k, inp.frontIn, inp.backIn, inp.disc ?? null, o.glass, kind === "open"); // openBare: khay trống, thấy núm giữ đĩa
    if (cache.size > 40) cache.clear();
    cache.set(key, c);
    return c;
  }
  let d: HTMLCanvasElement;
  switch (kind) {
    case "closed": d = drawClosed(s, inp.frontOut, inp.disc, o.glass); break;
    case "back": d = drawBack(s, inp.backOut, o.glass); break;
    case "open": d = drawOpen(s, inp.frontIn, inp.backIn, inp.disc, o.tray, o.glass, true); break;
    case "openBare": d = drawOpen(s, inp.frontIn, inp.backIn, inp.disc, o.tray, o.glass, false); break;
    case "spread": d = drawSpread(s, inp.pages[1] ?? null, inp.pages[2] ?? null); break;
    case "fan": d = drawFan(s, inp.pages.slice(0, 3)); break;
    case "disc": d = drawDisc(s, inp.disc ?? null); break;
  }
  c = centered(d);
  if (cache.size > 40) cache.clear();
  cache.set(key, c);
  return c;
}

// ---------- bố cục ----------
const GAP = 16; // mm giữa các đồ vật
function rows(list: Kind[][]): Placed[] {
  const hs = list.map((r) => Math.max(...r.map((k) => sizeOf(k)[1])));
  const total = hs.reduce((a, b) => a + b, 0) + GAP * (list.length - 1);
  const out: Placed[] = [];
  let y = -total / 2;
  list.forEach((r, i) => {
    const w = r.reduce((a, k) => a + sizeOf(k)[0], 0) + GAP * (r.length - 1);
    let x = -w / 2;
    for (const k of r) { out.push({ kind: k, x: x + sizeOf(k)[0] / 2, y: y + hs[i] / 2, rot: 0 }); x += sizeOf(k)[0] + GAP; }
    y += hs[i] + GAP;
  });
  return out;
}
function layout(inp: SystemInput, o: SystemOptions): Placed[] {
  const p = inp.pack;
  if (o.arrange === "single") {
    const k: Kind = o.single === "booklet" ? "spread" : o.single === "openEmpty" ? "openBare" : o.single;
    return [{ kind: k, x: 0, y: 0, rot: 0 }];
  }
  if (o.arrange === "stack") {
    // flat-lay: chồng lệch ở giữa, hộp đóng trên cùng, đĩa rời trồi ra 1 bên
    if (p === "box") return [{ kind: "open", x: 0, y: 0, rot: 0 }]; // CD + Hộp: chỉ hộp mở có đĩa
    const l: Placed[] = [{ kind: "open", x: -34, y: -44, rot: 0 }, { kind: "back", x: 70, y: 18, rot: 0 }];
    if (p === "booklet") l.push({ kind: "fan", x: 40, y: -40, rot: 0 });
    l.push({ kind: "disc", x: -96, y: 40, rot: 0 }, { kind: "closed", x: -18, y: 46, rot: 0 });
    return l;
  }
  // Lưới (mặc định)
  if (p === "box") return [{ kind: "open", x: 0, y: 0, rot: 0 }]; // CD + Hộp: chỉ hộp mở có đĩa (không đĩa rời)
  if (p === "booklet") return rows([["closed", "spread"], ["open", "back"]]);
  return rows([["closed", "back"], ["open"]]);
}
// khung bao (mm) của bố cục, tính cả góc xoay
function bounds(list: Placed[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of list) {
    const [w, h] = sizeOf(it.kind), a = (Math.abs(it.rot) * Math.PI) / 180;
    const bw = w * Math.cos(a) + h * Math.sin(a), bh = w * Math.sin(a) + h * Math.cos(a);
    x0 = Math.min(x0, it.x - bw / 2); x1 = Math.max(x1, it.x + bw / 2); y0 = Math.min(y0, it.y - bh / 2); y1 = Math.max(y1, it.y + bh / 2);
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

// bóng đổ 2 lớp của 1 đồ vật (≈60% độ đậm cũ, vì ảnh PNG đã có bóng sẵn) (chỉ bóng, không có hình — hình đặt ngoài khung, bóng dịch vào): cache cùng đồ vật
const shadows = new WeakMap<HTMLCanvasElement, { c: HTMLCanvasElement; pad: number }>();
function shadowOf(obj: HTMLCanvasElement, s: number) {
  const hit = shadows.get(obj);
  if (hit) return hit;
  const pad = Math.ceil(40 * s), FAR = obj.width + pad * 4;
  const c = document.createElement("canvas"); c.width = obj.width + pad * 2; c.height = obj.height + pad * 2;
  const x = c.getContext("2d")!;
  // bóng xa: nhạt, rộng, lệch xuống dưới phải
  x.shadowColor = "rgba(0,0,0,0.096)"; x.shadowBlur = 22 * s; x.shadowOffsetX = FAR + 6 * s; x.shadowOffsetY = 10 * s;
  x.drawImage(obj, pad - FAR, pad);
  // bóng tiếp xúc: đậm, sát cạnh
  x.shadowColor = "rgba(0,0,0,0.19)"; x.shadowBlur = 2.2 * s; x.shadowOffsetX = FAR + 0.4 * s; x.shadowOffsetY = 1 * s;
  x.drawImage(obj, pad - FAR, pad);
  const v = { c, pad };
  shadows.set(obj, v);
  return v;
}

// grain rất mịn (tile dùng chung)
let grain: HTMLCanvasElement | null = null;
function grainTile() {
  if (grain) return grain;
  grain = document.createElement("canvas"); grain.width = grain.height = 256;
  const x = grain.getContext("2d")!, d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  return grain;
}

/** Dựng cảnh vuông N×N. paintBg = null → nền trong suốt (tải PNG). */
export function renderSystem(N: number, inp: SystemInput, o: SystemOptions, paintBg: ((ctx: CanvasRenderingContext2D, W: number, H: number) => void) | null) {
  if (o.arrange === "tilt" || o.arrange === "tiltBack") return renderTilt(N, inp, o, paintBg, o.arrange === "tiltBack");
  const r = rng(o.seed * 9973 + 17);
  const list = layout(inp, o).map((it) => ({ ...it, rot: (r() * 8 - 4), x: it.x + (r() - 0.5) * 6, y: it.y + (r() - 0.5) * 6 }));
  const b = bounds(list);
  const usable = N * 0.8; // lề 10% mỗi bên
  const s = Math.min(usable / b.w, usable / b.h); // px/mm chung
  const cx = N / 2 - (b.x0 + b.w / 2) * s, cy = N / 2 - (b.y0 + b.h / 2) * s;

  const out = document.createElement("canvas"); out.width = out.height = N;
  const x = out.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  if (paintBg) paintBg(x, N, N);
  for (const it of list) {
    const { c, ax, ay } = objectCanvas(it.kind, s, inp, o);
    x.save();
    x.translate(cx + it.x * s, cy + it.y * s); x.rotate((it.rot * Math.PI) / 180);
    // bóng đổ (đổ lên cả đồ vật nằm dưới) rồi tới đồ vật
    const sh = shadowOf(c, s);
    x.drawImage(sh.c, -ax - sh.pad, -ay - sh.pad);
    x.drawImage(c, -ax, -ay);
    x.restore();
  }
  // grain 3%
  x.save(); x.globalAlpha = 0.03; x.globalCompositeOperation = paintBg ? "overlay" : "source-atop";
  x.fillStyle = x.createPattern(grainTile(), "repeat")!; x.fillRect(0, 0, N, N);
  x.restore();
  return out;
}

// ---------- Nghiêng: hộp CD đứng + đĩa nằm trên bàn — PHỐI CẢNH THẬT (camera 3D, điểm tụ) ----------
// Mỗi mặt (mặt hộp, gáy, mặt trên, đĩa) là 1 mặt phẳng 3D; ảnh dán lên bằng lưới tam giác nhỏ (chiếu từng điểm lưới qua camera)
// nên đúng phối cảnh, không méo. Đơn vị: mm. Trục: x ngang, y đứng, z hướng về phía người xem.
const THICK = 10.4; // mm — độ dày hộp CD
type V2 = { x: number; y: number };
type V3 = [number, number, number];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** camera phối cảnh: nhìn từ vị trí cam vào target, tiêu cự F (đơn vị tuỳ ý, sau đó co vừa khung) */
function camera(cam: V3, target: V3) {
  const f = norm3(sub3(target, cam)), r = norm3(cross3(f, [0, 1, 0])), u = cross3(r, f);
  return (p: V3): V2 => { const v = sub3(p, cam), z = dot3(v, f); return { x: dot3(v, r) / z, y: -dot3(v, u) / z }; };
}
/** vẽ 1 tam giác ảnh (s0,s1,s2 trên ảnh nguồn) vào tam giác đích (d0,d1,d2) — affine, nới 0,6 px để không hở đường nối */
function tri(x: CanvasRenderingContext2D, img: CanvasImageSource, s0: V2, s1: V2, s2: V2, d0: V2, d1: V2, d2: V2) {
  const cx = (d0.x + d1.x + d2.x) / 3, cy = (d0.y + d1.y + d2.y) / 3, g = (p: V2): V2 => { const dx = p.x - cx, dy = p.y - cy, l = Math.hypot(dx, dy) || 1; return { x: p.x + (dx / l) * 0.6, y: p.y + (dy / l) * 0.6 }; };
  const e0 = g(d0), e1 = g(d1), e2 = g(d2);
  const den = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y);
  if (Math.abs(den) < 1e-9) return;
  const a = (d0.x * (s1.y - s2.y) + d1.x * (s2.y - s0.y) + d2.x * (s0.y - s1.y)) / den;
  const b = (d0.y * (s1.y - s2.y) + d1.y * (s2.y - s0.y) + d2.y * (s0.y - s1.y)) / den;
  const c = (d0.x * (s2.x - s1.x) + d1.x * (s0.x - s2.x) + d2.x * (s1.x - s0.x)) / den;
  const d = (d0.y * (s2.x - s1.x) + d1.y * (s0.x - s2.x) + d2.y * (s1.x - s0.x)) / den;
  const e = (d0.x * (s1.x * s2.y - s2.x * s1.y) + d1.x * (s2.x * s0.y - s0.x * s2.y) + d2.x * (s0.x * s1.y - s1.x * s0.y)) / den;
  const f = (d0.y * (s1.x * s2.y - s2.x * s1.y) + d1.y * (s2.x * s0.y - s0.x * s2.y) + d2.y * (s0.x * s1.y - s1.x * s0.y)) / den;
  x.save(); x.beginPath(); x.moveTo(e0.x, e0.y); x.lineTo(e1.x, e1.y); x.lineTo(e2.x, e2.y); x.closePath(); x.clip();
  x.transform(a, b, c, d, e, f); x.drawImage(img, 0, 0); x.restore();
}
/** dán vùng ảnh src (x,y,w,h) lên mặt phẳng 3D có 4 góc q = [trên-trái, trên-phải, dưới-phải, dưới-trái] */
function quad3(x: CanvasRenderingContext2D, img: CanvasImageSource, src: { x: number; y: number; w: number; h: number }, q: [V3, V3, V3, V3], P: (p: V3) => V2, n = 18) {
  const pt = (u: number, v: number) => P(lerp3(lerp3(q[0], q[1], u), lerp3(q[3], q[2], u), v));
  const sp = (u: number, v: number): V2 => ({ x: src.x + src.w * u, y: src.y + src.h * v });
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const u0 = i / n, u1 = (i + 1) / n, v0 = j / n, v1 = (j + 1) / n;
    const a = pt(u0, v0), b = pt(u1, v0), c = pt(u1, v1), d = pt(u0, v1);
    tri(x, img, sp(u0, v0), sp(u1, v0), sp(u1, v1), a, b, c);
    tri(x, img, sp(u0, v0), sp(u1, v1), sp(u0, v1), a, c, d);
  }
}
/** vùng thân hộp trong canvas đồ vật (ảnh PNG: theo sheet.json · vẽ bằng code: cả canvas) */
function caseRect(c: HTMLCanvasElement, back: boolean) {
  const sp = sprites();
  if (!sp) return { x: 0, y: 0, w: c.width, h: c.height };
  const r = sp.sheet.closed.case, x0 = back ? 1 - r.x1 : r.x0;
  return { x: x0 * c.width, y: r.y0 * c.height, w: (r.x1 - r.x0) * c.width, h: (r.y1 - r.y0) * c.height };
}
/** mặt gáy (bề dày × cao) theo tray card mặt ngoài: side 0 = gáy trái, 1 = gáy phải */
function spineCanvas(px: number, img: HTMLImageElement | null | undefined, side: 0 | 1) {
  const T = Math.max(4, Math.round(THICK * px)), H = Math.max(4, Math.round(CASE_H * px));
  const c = document.createElement("canvas"); c.width = T; c.height = H;
  const x = c.getContext("2d")!;
  x.fillStyle = "#e6eaf0"; x.fillRect(0, 0, T, H); // nhựa
  if (img) {
    const card = coverCrop(img, CARD_W / CARD_H, 2400), sw = (CARD_SPINE / CARD_W) * card.width;
    const ch = CARD_H * px, cy = (H - ch) / 2, gw = CARD_SPINE * px, gx = (T - gw) / 2;
    x.drawImage(card, side ? card.width - sw : 0, 0, sw, card.height, gx, cy, gw, ch);
  }
  const g = x.createLinearGradient(0, 0, T, 0);
  g.addColorStop(0, "rgba(255,255,255,0.35)"); g.addColorStop(0.5, "rgba(255,255,255,0.05)"); g.addColorStop(1, "rgba(255,255,255,0.3)");
  x.fillStyle = g; x.fillRect(0, 0, T, H);
  x.strokeStyle = "rgba(255,255,255,0.9)"; x.lineWidth = Math.max(1, 0.35 * px); x.strokeRect(0.5, 0.5, T - 1, H - 1);
  return c;
}
function renderTilt(N: number, inp: SystemInput, o: SystemOptions, paintBg: ((ctx: CanvasRenderingContext2D, W: number, H: number) => void) | null, back: boolean) {
  const W2 = CASE_W / 2, H = CASE_H, T2 = THICK / 2, sg = back ? 1 : -1; // gáy ở phía x = sg · W/2 (trước: trái · sau: phải)
  // camera: lệch về phía gáy ~50° (thấy rõ gáy), cao ~24°, cách ~55 cm — như ảnh chụp sản phẩm
  const az = (50 * Math.PI) / 180 * sg, el = (24 * Math.PI) / 180, dist = 560;
  const target: V3 = [-sg * 12, 52, 40];
  const cam: V3 = [target[0] + Math.sin(az) * Math.cos(el) * dist, target[1] + Math.sin(el) * dist, target[2] + Math.cos(az) * Math.cos(el) * dist];
  const proj = camera(cam, target);
  const R = DISC_R, disc: V3 = [-sg * 52, 0.6, T2 + R + 36]; // đĩa nằm trên bàn, phía trước lệch về phía không có gáy
  const front: [V3, V3, V3, V3] = [[-W2, H, T2], [W2, H, T2], [W2, 0, T2], [-W2, 0, T2]];
  const xs = sg * W2;
  const side: [V3, V3, V3, V3] = back ? [[xs, H, T2], [xs, H, -T2], [xs, 0, -T2], [xs, 0, T2]] : [[xs, H, -T2], [xs, H, T2], [xs, 0, T2], [xs, 0, -T2]];
  const top: V3[] = [[-W2, H, -T2], [W2, H, -T2], [W2, H, T2], [-W2, H, T2]];
  const ring = (c: V3, r: number, y: number, n = 48): V3[] => Array.from({ length: n }, (_, i) => [c[0] + Math.cos((i / n) * Math.PI * 2) * r, y, c[2] + Math.sin((i / n) * Math.PI * 2) * r] as V3);
  // co vừa khung (80%)
  const all = [...front, ...side, ...top, ...ring(disc, R, 0)].map(proj);
  const x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x)), y0 = Math.min(...all.map((p) => p.y)), y1 = Math.max(...all.map((p) => p.y));
  const k = Math.min((N * 0.8) / (x1 - x0), (N * 0.8) / (y1 - y0)), ox = N / 2 - ((x0 + x1) / 2) * k, oy = N / 2 - ((y0 + y1) / 2) * k;
  const P = (p: V3): V2 => { const q = proj(p); return { x: ox + q.x * k, y: oy + q.y * k }; };
  const px = (N * 0.8) / CASE_W * 1.4; // độ nét ảnh nguồn (px / mm)

  const out = document.createElement("canvas"); out.width = out.height = N;
  const x = out.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  if (paintBg) paintBg(x, N, N);
  const poly = (ps: V2[]) => { x.beginPath(); ps.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); };
  const blurPx = N / 1000;

  // bóng trên mặt bàn: bóng dài mềm đổ về sau (đèn phía trước-bên) + bóng tiếp xúc sát đáy
  const foot: V3[] = [[-W2, 0, -T2], [W2, 0, -T2], [W2, 0, T2], [-W2, 0, T2]];
  const longSh: V3[] = [[-W2 + 18 * -sg, 0, -T2 - 70], [W2 + 18 * -sg, 0, -T2 - 70], [W2, 0, T2], [-W2, 0, T2]];
  x.save(); x.filter = `blur(${22 * blurPx}px)`; x.fillStyle = "rgba(0,0,0,0.20)"; poly(longSh.map(P)); x.fill(); x.restore();
  x.save(); x.filter = `blur(${3 * blurPx}px)`; x.fillStyle = "rgba(0,0,0,0.38)"; poly(foot.map(P)); x.fill(); x.restore();
  // bóng đĩa
  x.save(); x.filter = `blur(${8 * blurPx}px)`; x.fillStyle = "rgba(0,0,0,0.22)"; poly(ring([disc[0] + 4, 0, disc[2] - 6], R * 0.98, 0).map(P)); x.fill(); x.restore();

  // mặt trên (nhựa)
  const tp = top.map(P);
  poly(tp); const tg = x.createLinearGradient(tp[0].x, tp[0].y, tp[2].x, tp[2].y);
  tg.addColorStop(0, "rgba(245,248,252,0.98)"); tg.addColorStop(1, "rgba(212,218,228,0.98)"); x.fillStyle = tg; x.fill();
  x.strokeStyle = "rgba(0,0,0,0.12)"; x.lineWidth = Math.max(1, N / 1600); x.stroke();

  // gáy
  const sc = spineCanvas(px, inp.backOut ?? null, back ? 1 : 0);
  quad3(x, sc, { x: 0, y: 0, w: sc.width, h: sc.height }, side, P, 4);
  x.save(); poly(side.map(P)); x.fillStyle = "rgba(0,0,0,0.10)"; x.fill(); x.restore(); // mặt bên tối hơn chút

  // mặt hộp (ảnh hộp đóng / mặt sau)
  const face = objectCanvas(back ? "back" : "closed", px, inp, o).c, cr = caseRect(face, back);
  quad3(x, face, cr, front, P, 12);
  const fp = front.map(P);
  x.save(); poly(fp); x.clip();
  const lg = x.createLinearGradient(fp[0].x, fp[0].y, fp[2].x, fp[2].y);
  lg.addColorStop(0, "rgba(255,255,255,0.14)"); lg.addColorStop(0.5, "rgba(255,255,255,0)"); lg.addColorStop(1, "rgba(0,0,0,0.07)");
  x.fillStyle = lg; x.fillRect(0, 0, N, N); x.restore();
  // mép nhựa sáng ở cạnh trước
  x.strokeStyle = "rgba(255,255,255,0.7)"; x.lineWidth = Math.max(1, N / 1400);
  x.beginPath(); const e0 = P(back ? front[1] : front[0]), e1 = P(back ? front[2] : front[3]); x.moveTo(e0.x, e0.y); x.lineTo(e1.x, e1.y); x.stroke();

  // đĩa nằm trên bàn
  if (inp.disc !== undefined) {
    const dsk = objectCanvas("disc", px, inp, o), sp = sprites(), r = sp ? sp.sheet.disc.r * dsk.c.width : dsk.c.width / 2; // bán kính đĩa trong canvas
    quad3(x, dsk.c, { x: dsk.ax - r, y: dsk.ay - r, w: r * 2, h: r * 2 },
      [[disc[0] - R, disc[1], disc[2] - R], [disc[0] + R, disc[1], disc[2] - R], [disc[0] + R, disc[1], disc[2] + R], [disc[0] - R, disc[1], disc[2] + R]], P, 14);
  }
  // grain 3%
  x.save(); x.globalAlpha = 0.03; x.globalCompositeOperation = paintBg ? "overlay" : "source-atop";
  x.fillStyle = x.createPattern(grainTile(), "repeat")!; x.fillRect(0, 0, N, N);
  x.restore();
  return out;
}
