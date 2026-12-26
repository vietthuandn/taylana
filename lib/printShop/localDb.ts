"use client";
/* App Windows: dữ liệu Bàn in lưu TRÊN MÁY (IndexedDB "taylana-data") — cùng các hàm như lib/printShop/db (bản Supabase).
   Kho: batches · orders · items · rules · addons · packs. Có sao lưu / khôi phục ra file JSON (không gồm ảnh). */
import type { Addon, Batch, Item, Order, Pack, Progress, Rule } from "./types";

const DB = "taylana-data";
const STORES = ["batches", "orders", "items", "rules", "addons", "packs"] as const;
type Store = (typeof STORES)[number];
let dbp: Promise<IDBDatabase> | null = null;
function open() {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: "id" });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}
async function all<T>(s: Store): Promise<T[]> {
  const d = await open();
  return new Promise((res, rej) => { const q = d.transaction(s).objectStore(s).getAll(); q.onsuccess = () => res(q.result as T[]); q.onerror = () => rej(q.error); });
}
async function get<T>(s: Store, id: string): Promise<T | null> {
  const d = await open();
  return new Promise((res, rej) => { const q = d.transaction(s).objectStore(s).get(id); q.onsuccess = () => res((q.result as T) ?? null); q.onerror = () => rej(q.error); });
}
async function write(s: Store, fn: (st: IDBObjectStore) => void) {
  const d = await open();
  return new Promise<void>((res, rej) => { const t = d.transaction(s, "readwrite"); fn(t.objectStore(s)); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
const put = <T extends { id: string }>(s: Store, rows: T[]) => write(s, (st) => rows.forEach((r) => st.put(r)));
const del = (s: Store, ids: string[]) => write(s, (st) => ids.forEach((id) => st.delete(id)));
async function patch<T extends { id: string }>(s: Store, ids: string[], v: Partial<T>) {
  const rows = (await Promise.all(ids.map((id) => get<T>(s, id)))).filter(Boolean) as T[];
  await put(s, rows.map((r) => ({ ...r, ...v, id: r.id })));
}
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export const MIGRATE = "";
export const listBatches = async () => (await all<Batch>("batches")).sort((a, b) => b.created_at.localeCompare(a.created_at));
export const getBatch = (id: string) => get<Batch>("batches", id);
export async function createBatch(name: string) { const b: Batch = { id: uid(), name, status: "doing", created_at: now(), finished_at: null, progress: null }; await put("batches", [b]); return b; }
export const patchBatch = (id: string, v: Partial<Batch>) => patch<Batch>("batches", [id], v);
export async function deleteBatch(id: string) {
  const os = await listOrders(id);
  const its = await listItems(os.map((o) => o.id));
  await del("items", its.map((i) => i.id)); await del("orders", os.map((o) => o.id)); await del("batches", [id]);
}
export const saveProgress = (id: string, progress: Progress) => patchBatch(id, { progress });

export const listOrders = async (batch: string) => (await all<Order>("orders")).filter((o) => o.batch_id === batch).sort((a, b) => a.seq - b.seq);
export async function insertOrders(rows: Omit<Order, "id" | "status" | "created_at">[]) {
  const out = rows.map((r) => ({ ...r, id: uid(), status: "new" as const, created_at: now() })) as Order[];
  await put("orders", out); return out;
}
export const patchOrder = (id: string, v: Partial<Order>) => patch<Order>("orders", [id], v);
export const patchOrders = (ids: string[], v: Partial<Order>) => patch<Order>("orders", ids, v);
export async function deleteOrder(id: string) { const its = await listItems([id]); await del("items", its.map((i) => i.id)); await del("orders", [id]); }

export async function listItems(orderIds: string[]) { const set = new Set(orderIds); return (await all<Item>("items")).filter((i) => set.has(i.order_id)); }
export async function upsertItem(v: Omit<Item, "id">) {
  const old = (await all<Item>("items")).find((i) => i.order_id === v.order_id && i.slot === v.slot);
  const it: Item = { adj: null, ...old, ...v, id: old?.id ?? uid() };
  await put("items", [it]); return it;
}
export const patchItemAdj = (id: string, adj: Item["adj"]) => patch<Item>("items", [id], { adj });
export async function deleteItem(order_id: string, slot: string) { const its = (await all<Item>("items")).filter((i) => i.order_id === order_id && i.slot === slot); await del("items", its.map((i) => i.id)); }

export const listRules = async () => (await all<Rule>("rules")).sort((a, b) => a.sort_order - b.sort_order);
export async function insertRule(v: Partial<Rule>) { const r = { package_id: null, package_front: null, package_label: null, addon_id: null, addon_code: null, sort_order: 0, pattern: "", result: "skip", ...v, id: uid() } as Rule; await put("rules", [r]); return r; }
export const patchRule = (id: string, v: Partial<Rule>) => patch<Rule>("rules", [id], v);
export const deleteRule = (id: string) => del("rules", [id]);

export const listAddons = async () => (await all<Addon>("addons")).sort((a, b) => a.sort_order - b.sort_order);
export async function upsertAddon(v: Partial<Addon>) { const a = { code: "", name: "", w_cm: 5.5, h_cm: 8.5, sides: ["Mặt trước"], rounded: false, group_key: "card", sort_order: 0, is_active: true, ...v, id: v.id ?? uid() } as Addon; await put("addons", [a]); return a; }
export const deleteAddon = (id: string) => del("addons", [id]);

// ---------- gói CD (web lấy từ sản phẩm CD; app tự quản lý) ----------
export const DEFAULT_PACKS: Pack[] = [
  { id: "combo-1", name: "Combo 1 mặt", front: 1, back: 1, disc: true },
  { id: "combo-2", name: "Combo + 2 bìa 2 mặt", front: 2, back: 2, disc: true },
  { id: "booklet-8", name: "Combo + Booklet 8 trang", front: 8, back: 2, disc: true },
  { id: "booklet-12", name: "Combo + Booklet 12 trang", front: 12, back: 2, disc: true },
];
type PackRow = Pack & { sort_order?: number };
export async function listPacks(): Promise<Pack[]> {
  let rows = await all<PackRow>("packs");
  if (!rows.length && !localStorage.getItem("taylana-packs-seeded")) { await put("packs", DEFAULT_PACKS.map((p, i) => ({ ...p, sort_order: i }))); localStorage.setItem("taylana-packs-seeded", "1"); rows = await all<PackRow>("packs"); }
  return rows.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(({ sort_order: _s, ...p }) => p); // eslint-disable-line @typescript-eslint/no-unused-vars
}
export const savePacks = async (list: Pack[]) => { const old = await all<PackRow>("packs"); await del("packs", old.filter((o) => !list.some((p) => p.id === o.id)).map((o) => o.id)); await put("packs", list.map((p, i) => ({ ...p, sort_order: i }))); };

// ---------- sao lưu / khôi phục ----------
export type Backup = { app: "taylana"; kind: "full" | "settings"; at: string } & Partial<Record<Store, unknown[]>>;
export async function exportData(kind: "full" | "settings"): Promise<Backup> {
  const pick: readonly Store[] = kind === "full" ? STORES : ["rules", "addons", "packs"];
  const out: Backup = { app: "taylana", kind, at: now() };
  for (const s of pick) out[s] = await all(s);
  return out;
}
/** nhập file sao lưu (hoặc file "cài đặt" xuất từ web): ghi đè theo id, không xoá dữ liệu khác */
export async function importData(b: Backup) {
  if (b?.app !== "taylana") throw new Error("File không đúng định dạng sao lưu Taylana.");
  let n = 0;
  // file có gói CD → thay hẳn danh sách gói (quy tắc / đơn trỏ tới mã gói trong file)
  if (b.packs?.length) { const ids = new Set((b.packs as { id: string }[]).map((p) => p.id)); await del("packs", (await all<PackRow>("packs")).filter((p) => !ids.has(p.id)).map((p) => p.id)); }
  for (const s of STORES) { const rows = (b[s] ?? []) as { id: string }[]; if (rows.length) { await put(s, rows); n += rows.length; } }
  if (b.packs?.length) localStorage.setItem("taylana-packs-seeded", "1");
  return n;
}
