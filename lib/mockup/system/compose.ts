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

// ---------- Nghiêng: hộp đứng xoay chéo (thấy gáy) + đĩa nằm phía trước — phép chiếu song song (affine), không méo ảnh ----------
const THICK = 10.4; // mm — độ dày hộp CD
type V = { x: number; y: number };
const add = (a: V, b: V, k = 1): V => ({ x: a.x + b.x * k, y: a.y + b.y * k });
/** vùng thân hộp trong canvas đồ vật (ảnh PNG: theo sheet.json · vẽ bằng code: cả canvas) */
function caseRect(c: HTMLCanvasElement, back: boolean) {
  const sp = sprites();
  if (!sp) return { x: 0, y: 0, w: c.width, h: c.height };
  const r = sp.sheet.closed.case, x0 = back ? 1 - r.x1 : r.x0;
  return { x: x0 * c.width, y: r.y0 * c.height, w: (r.x1 - r.x0) * c.width, h: (r.y1 - r.y0) * c.height };
}
/** dải gáy (theo tray card mặt ngoài): side 0 = gáy trái, 1 = gáy phải — canvas T × H px (1 px = 1/s mm) */
function spineCanvas(s: number, img: HTMLImageElement | null | undefined, side: 0 | 1) {
  const T = Math.max(2, Math.round(THICK * s)), H = Math.max(2, Math.round(CASE_H * s));
  const c = document.createElement("canvas"); c.width = T; c.height = H;
  const x = c.getContext("2d")!;
  x.fillStyle = "rgba(226,231,238,0.92)"; x.fillRect(0, 0, T, H); // nhựa
  if (img) {
    const card = coverCrop(img, CARD_W / CARD_H, 2400), sw = (CARD_SPINE / CARD_W) * card.width;
    const ch = CARD_H * s, cy = (H - ch) / 2;
    // gáy giấy rộng CARD_SPINE (6 mm) căn giữa bề dày hộp
    const gw = CARD_SPINE * s, gx = (T - gw) / 2;
    x.drawImage(card, side ? card.width - sw : 0, 0, sw, card.height, gx, cy, gw, ch);
  }
  // kính + mép nhựa
  const g = x.createLinearGradient(0, 0, T, 0);
  g.addColorStop(0, "rgba(255,255,255,0.45)"); g.addColorStop(0.35, "rgba(255,255,255,0.08)"); g.addColorStop(1, "rgba(0,0,0,0.12)");
  x.fillStyle = g; x.fillRect(0, 0, T, H);
  x.strokeStyle = "rgba(255,255,255,0.85)"; x.lineWidth = Math.max(1, 0.4 * s); x.strokeRect(0.5, 0.5, T - 1, H - 1);
  return c;
}
function renderTilt(N: number, inp: SystemInput, o: SystemOptions, paintBg: ((ctx: CanvasRenderingContext2D, W: number, H: number) => void) | null, back: boolean) {
  // hướng trục (mm → màn hình): u = bề ngang mặt hộp, d = bề dày (lùi ra sau), dọc = thẳng đứng
  const u: V = back ? { x: 0.9, y: -0.17 } : { x: 0.9, y: 0.17 };
  const d: V = back ? { x: 0.5, y: -0.36 } : { x: -0.5, y: -0.36 };
  // toạ độ mm (s = 1): O = góc trên-trái mặt hộp
  const O: V = { x: 0, y: 0 };
  const corners = [O, add(O, u, CASE_W), add(add(O, u, CASE_W), { x: 0, y: CASE_H }), add(O, { x: 0, y: CASE_H }),
    add(O, d, THICK), add(add(O, u, CASE_W), d, THICK), add(add(O, d, THICK), { x: 0, y: CASE_H }), add(add(add(O, u, CASE_W), d, THICK), { x: 0, y: CASE_H })];
  // đĩa nằm phía trước, lệch về phía không có gáy
  const DY = 0.5; // ép dọc (đĩa nằm trên mặt bàn)
  const dc: V = back ? add(O, u, CASE_W * 0.18) : add(O, u, CASE_W * 0.82); const discC = { x: dc.x, y: dc.y + CASE_H + 18 };
  const pts = [...corners, { x: discC.x - DISC_R, y: discC.y - DISC_R * DY }, { x: discC.x + DISC_R, y: discC.y + DISC_R * DY }];
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
  const s = Math.min((N * 0.8) / (x1 - x0), (N * 0.8) / (y1 - y0));
  const ox = N / 2 - ((x0 + x1) / 2) * s, oy = N / 2 - ((y0 + y1) / 2) * s;
  const P = (p: V): V => ({ x: ox + p.x * s, y: oy + p.y * s });

  const out = document.createElement("canvas"); out.width = out.height = N;
  const x = out.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  if (paintBg) paintBg(x, N, N);
  const poly = (ps: V[]) => { x.beginPath(); ps.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); };

  // bóng hộp trên mặt bàn (đổ chéo về phía sau)
  const base = [corners[3], corners[2], corners[7], corners[6]].map(P), sh = { x: back ? -14 * s : 14 * s, y: -4 * s };
  x.save(); x.filter = `blur(${10 * s}px)`; x.fillStyle = "rgba(0,0,0,0.22)";
  poly([base[0], base[1], { x: base[1].x + sh.x, y: base[1].y + sh.y - 40 * s }, { x: base[0].x + sh.x, y: base[0].y + sh.y - 40 * s }]); x.fill();
  x.restore();
  x.save(); x.filter = `blur(${2 * s}px)`; x.fillStyle = "rgba(0,0,0,0.28)"; poly(base); x.fill(); x.restore();

  // mặt trên (nhựa mỏng)
  const top = [corners[0], corners[1], corners[5], corners[4]].map(P);
  x.save(); poly(top); const tg = x.createLinearGradient(top[0].x, top[0].y, top[2].x, top[2].y);
  tg.addColorStop(0, "rgba(250,252,255,0.95)"); tg.addColorStop(1, "rgba(205,212,222,0.95)"); x.fillStyle = tg; x.fill();
  x.strokeStyle = "rgba(0,0,0,0.12)"; x.lineWidth = Math.max(1, 0.3 * s); x.stroke(); x.restore();

  // gáy: bên trái (mặt trước) / bên phải (mặt sau)
  const spine = spineCanvas(s, inp.backOut ?? null, back ? 1 : 0), so = P(back ? corners[1] : corners[0]);
  x.save(); x.setTransform(d.x, d.y, 0, 1, so.x, so.y); x.drawImage(spine, 0, 0); x.restore();

  // mặt hộp: ảnh hộp đóng (mặt trước) / mặt sau — biến đổi affine theo trục u
  const face = objectCanvas(back ? "back" : "closed", s, inp, o).c, cr = caseRect(face, back);
  const a = u.x * (CASE_W * s) / cr.w, b = u.y * (CASE_W * s) / cr.w, dd = (CASE_H * s) / cr.h, fo = P(O);
  x.save(); poly([corners[0], corners[1], corners[2], corners[3]].map(P)); x.clip();
  x.setTransform(a, b, 0, dd, fo.x - a * cr.x, fo.y - b * cr.x - dd * cr.y); x.drawImage(face, 0, 0); x.restore();
  // ánh sáng chéo trên mặt hộp
  x.save(); poly([corners[0], corners[1], corners[2], corners[3]].map(P)); x.clip();
  const lg = x.createLinearGradient(P(corners[0]).x, P(corners[0]).y, P(corners[2]).x, P(corners[2]).y);
  lg.addColorStop(0, "rgba(255,255,255,0.12)"); lg.addColorStop(0.45, "rgba(255,255,255,0)"); lg.addColorStop(1, "rgba(0,0,0,0.08)");
  x.fillStyle = lg; x.fillRect(0, 0, N, N); x.restore();

  // đĩa nằm trên bàn
  if (inp.disc !== undefined) {
    const dsk = objectCanvas("disc", s, inp, o), c = P(discC);
    x.save(); x.translate(c.x, c.y); x.scale(1, DY);
    x.shadowColor = "rgba(0,0,0,0.25)"; x.shadowBlur = 8 * s; x.shadowOffsetY = 6 * s;
    x.drawImage(dsk.c, -dsk.ax, -dsk.ay); x.restore();
  }
  // grain 3%
  x.save(); x.globalAlpha = 0.03; x.globalCompositeOperation = paintBg ? "overlay" : "source-atop";
  x.fillStyle = x.createPattern(grainTile(), "repeat")!; x.fillRect(0, 0, N, N);
  x.restore();
  return out;
}
