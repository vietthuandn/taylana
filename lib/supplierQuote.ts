// Báo giá nhà cung cấp — dùng chung cho trang admin (/admin/bao-gia) và trang nhà cung cấp (/bao-gia/<token>)
export type QuoteItem = { id: string; name: string; image_url: string | null; qty: number; unit: string; price_vnd: number | null; ship_vnd: number | null; supplier_note?: string; sort?: number; need_id?: string | null; chosen_at?: string | null };
export type Need = { id: string; sort: number; name: string; image_url: string | null; qty: number; unit: string; closed_at: string | null };
export type Quote = { id: string; token: string; title: string; supplier: string; note: string; submitted_at: string | null; created_at: string; updated_at: string };

export const UNITS = ["Chiếc", "Hộp", "Thùng"];
export const vnd = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? "—" : `${Math.round(n).toLocaleString("vi-VN")}đ`);
/** Tiền Việt 1 dòng = số lượng × đơn giá + phí vận chuyển (chưa có đơn giá → null) */
export const lineTotal = (i: Pick<QuoteItem, "qty" | "price_vnd" | "ship_vnd">) =>
  i.price_vnd === null || i.price_vnd === undefined ? null : (Number(i.qty) || 0) * i.price_vnd + (i.ship_vnd ?? 0);
export const quoteTotal = (items: QuoteItem[]) => items.reduce((s, i) => s + (lineTotal(i) ?? 0), 0);
export const quoteLink = (token: string) => `${typeof location !== "undefined" ? location.origin : ""}/bao-gia/${token}`;
/** "1.250.000" → 1250000 · rỗng → null */
export const parseVnd = (s: string) => { const d = s.replace(/[^\d]/g, ""); return d ? Number(d) : null; };
export const fmtVnd = (n: number | null) => (n === null ? "" : n.toLocaleString("vi-VN"));
