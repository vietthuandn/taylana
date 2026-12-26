"use client";
/* Bàn in → 1 phiên: lưới thẻ đơn (2–3 cột). Mỗi thẻ: username, mã đơn, Gói, món lẻ (thêm / bớt), số lượng, trạng thái
   ảnh; các ô ảnh đúng theo gói + món, hình dạng thật, cảnh báo độ phân giải thấp / sai tỉ lệ. Kéo thả 1 file vào 1 ô · nhiều file
   lên thẻ (xếp theo tên file) · thư mục lớn / .zip lên đầu trang (thư mục con ≈ username / mã đơn) · kéo ảnh giữa các ô để đổi chỗ.
   Ảnh chỉ lưu trên máy (IndexedDB). Lọc: Tất cả / Thiếu ảnh / Đủ ảnh / Đã in / Chưa xác định · tìm username · chọn đơn để in. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, ArrowRightLeft, Box, Check, Copy, FileText, FolderInput, HardDrive, Plus, RotateCw, Search, Settings, Trash2, Upload, X } from "lucide-react";
import { DriveImport } from "@/components/drive/DriveImport";
import { driveEnabled } from "@/lib/drive";
import { mmToPx } from "@/lib/print";
import { createBatch, deleteItem, deleteOrder, getBatch, listBatches, insertOrders, insertRule, listAddons, listItems, listOrders, listRules, patchItemAdj, patchOrder, upsertItem } from "@/lib/printShop/db";
import { drawAdj } from "@/lib/printShop/pdf";
import { BACK_FOLD, BACK_SPINE, BACK_W } from "@/lib/scrapbook/surface";
import { delFile, fileKey, getFile, moveOrderFiles, putFile } from "@/lib/printShop/files";
import { IMG_RE, dims, foldersFromDrop, similar, thumbUrl, type Folder } from "@/lib/printShop/img";
import { MockupModal } from "./MockupModal";
import { BAN_IN, batchHref } from "@/lib/printShop/desktop";
import { assign, matchSlot } from "@/lib/printShop/match";
import { resolve } from "@/lib/printShop/rules";
import { copiesOf, noMusic, packsOf, slotsOf, type Adj, type Addon, type Batch, type Item, type Order, type Pack, type Rule, type Slot } from "@/lib/printShop/types";
import { confirmDialog } from "@/components/ui/dialog";
import { Badge, Button, toast } from "@/components/admin/ui";
import { cx } from "@/components/admin/styles";
import { ImportModal, type NewOrder } from "./ImportModal";
import { SettingsModal } from "./SettingsModal";
import { PrintBar } from "./PrintBar";
import { pickingListPdf } from "@/lib/printShop/picking";
import { openPdf } from "@/lib/printShop/pdf";

type Filter = "all" | "missing" | "full" | "printed" | "unresolved";
const DRAG = "text/ban-in-slot";
export const BLEED_MM = 2;

export function Workspace({ batchId, packs }: { batchId: string; packs: Pack[] }) {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [err, setErr] = useState("");
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [moving, setMoving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [settings, setSettings] = useState(false);
  const [viewer, setViewer] = useState<{ order: Order; slot: Slot } | null>(null);
  const [driveFor, setDriveFor] = useState<{ o: Order; only: (s: Slot) => boolean } | null>(null); // "Từ Google Drive" cho 1 bản của gói / món
  const [unmatched, setUnmatched] = useState<{ orderId: string; files: File[] }[]>([]);
  const [folderMap, setFolderMap] = useState<{ folders: Folder[]; to: Record<string, string> } | null>(null);
  const [dropOver, setDropOver] = useState(false);
  const [mock, setMock] = useState<{ o: Order; inst: number } | null>(null); // mockup của 1 bản (inst: 1, 2…)

  const load = useCallback(async () => {
    try {
      const [b, o, r, a] = await Promise.all([getBatch(batchId), listOrders(batchId), listRules(), listAddons()]);
      setBatch(b); setOrders(o); setRules(r); setAddons(a);
      setItems(await listItems(o.map((x) => x.id)));
      setErr("");
    } catch (e) { setErr(e instanceof Error ? e.message : "Lỗi tải"); }
  }, [batchId]);
  useEffect(() => { load(); }, [load]);

  // ảnh thu nhỏ từ IndexedDB
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const it of items) {
        const k = fileKey(batchId, it.order_id, it.slot);
        const f = await getFile(k).catch(() => undefined);
        if (stop) return;
        if (!f) { setThumbs((m) => (m[k] === "" ? m : { ...m, [k]: "" })); continue; }
        // đã căn chỉnh → ảnh thu nhỏ là phần đã cắt (giống bản in)
        const o = orders.find((x) => x.id === it.order_id), sl = o ? slotsFor(o).find((x) => x.key === it.slot) : undefined;
        const u = await thumbUrl(k, f.blob, f.at, it.adj && sl ? { w: sl.w, h: sl.h, rot: it.rot, adj: it.adj } : null);
        if (!stop) setThumbs((m) => (m[k] === u ? m : { ...m, [k]: u }));
      }
    })();
    return () => { stop = true; };
  }, [items, batchId]); // eslint-disable-line react-hooks/exhaustive-deps

  const packOf = useCallback((o: Order) => packs.find((p) => p.id === packsOf(o)[0]?.id) ?? null, [packs]);
  const slotsFor = useCallback((o: Order) => slotsOf(o, packs, addons), [packs, addons]);
  const itemOf = (o: Order, s: string) => items.find((i) => i.order_id === o.id && i.slot === s);
  /** ô có ảnh thật sự trên máy này (dữ liệu có nhưng IndexedDB bị xoá → coi như thiếu) */
  const has = (o: Order, s: string) => !!itemOf(o, s) && thumbs[fileKey(batchId, o.id, s)] !== "";
  const stat = useCallback((o: Order) => { const ss = slotsFor(o).filter((s) => !s.optional); const n = ss.filter((s) => has(o, s.key)).length; return { total: ss.length, n, full: slotsFor(o).length > 0 && n === ss.length }; }, [slotsFor, items, thumbs]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => orders.filter((o) => {
    const s = stat(o);
    if (q.trim() && !o.username.toLowerCase().includes(q.trim().toLowerCase()) && !o.order_code.includes(q.trim())) return false;
    return filter === "all" || (filter === "missing" && !s.full && !o.unresolved) || (filter === "full" && s.full) || (filter === "printed" && o.status === "printed") || (filter === "unresolved" && (o.unresolved || !s.total));
  }), [orders, filter, q, stat]);

  // ---------- thêm đơn ----------
  async function addOrders(list: NewOrder[]) {
    let seq = Math.max(0, ...orders.map((o) => o.seq));
    const rows = list.map(({ row, manual }) => {
      const r = manual ? { ...manual, packs: manual.package_id ? [{ id: manual.package_id, qty: manual.qty }] : [], qty: 1, unresolved: !manual.package_id && !manual.addons.length } : resolve(row.lines, rules, packs, addons);
      return {
        batch_id: batchId, seq: ++seq, order_code: row.order_code, username: row.username, lines: row.lines,
        product: row.lines.map((l) => l.product).filter(Boolean).join(" | "), variation: row.lines.map((l) => noMusic(l.variation)).filter(Boolean).join(" | "),
        qty: 1, package_id: r.packs[0]?.id ?? null, packs: r.packs, addons: r.addons, music: false, unresolved: r.unresolved,
      };
    });
    try { const ins = await insertOrders(rows); setOrders((c) => [...c, ...ins]); setImporting(false); toast(`Đã thêm ${ins.length} đơn${ins.some((x) => x.unresolved) ? ` · ${ins.filter((x) => x.unresolved).length} chưa xác định` : ""}`); }
    catch (e) { toast(e instanceof Error ? e.message : "Thêm đơn thất bại", "err"); }
  }
  async function setOrder(o: Order, v: Partial<Order>, remember?: { result: "package" | "addon"; id: string }) {
    setOrders((c) => c.map((x) => (x.id === o.id ? { ...x, ...v } : x)));
    try { await patchOrder(o.id, v); } catch (e) { toast(e instanceof Error ? e.message : "Lỗi", "err"); return; }
    // sửa tay đơn "Chưa xác định" → hỏi nhớ quy tắc
    const pattern = (o.lines?.find((l) => l.variation)?.variation || o.variation.split(" | ")[0] || "").trim();
    if (remember && o.unresolved && pattern && await confirmDialog({ title: "Nhớ quy tắc này cho lần sau?", message: `Phân loại có cụm “${pattern}” → ${remember.result === "package" ? `gói ${packs.find((p) => p.id === remember.id)?.name}` : `món ${addons.find((a) => a.id === remember.id)?.name}`}.`, confirmText: "Nhớ quy tắc", cancelText: "Không" })) {
      try { const r = await insertRule({ pattern, result: remember.result, package_id: remember.result === "package" ? remember.id : null, addon_id: remember.result === "addon" ? remember.id : null, sort_order: rules.length + 1 }); setRules((c) => [...c, r]); toast("Đã lưu quy tắc"); } catch (e) { toast(e instanceof Error ? e.message : "Lỗi", "err"); }
    }
  }

  /** số bản in giống hệt của 1 bản (+1 → +2…): lưu trong packs[].copies, không cần tải lại ảnh */
  async function setCopies(o: Order, inst: number, d: number) {
    let idx = 0;
    const next = packsOf(o).map((pq) => {
      const cps = Array.from({ length: Math.max(1, pq.qty) }, (_, k) => Math.max(1, pq.copies?.[k] ?? 1));
      for (let k = 0; k < cps.length; k++) if (++idx === inst) cps[k] = Math.max(1, Math.min(99, cps[k] + d));
      return { ...pq, copies: cps };
    });
    await setOrder(o, { packs: next });
  }
  /** món lẻ: thêm 1 món giống hệt (chép ảnh + xoay + căn chỉnh) — piece = "a:<id>:<lần>" */
  async function dupAddon(o: Order, piece: string) {
    const [, aid] = piece.split(":"), n = o.addons.filter((x) => x === aid).length + 1, from = `${piece}:`, to = `a:${aid}:${n}:`;
    const src = items.filter((it) => it.order_id === o.id && it.slot.startsWith(from));
    const blobs = await Promise.all(src.map((it) => getFile(fileKey(batchId, o.id, it.slot))));
    await setOrder(o, { addons: [...o.addons, aid] });
    const made: Item[] = [];
    for (const [i, it] of src.entries()) {
      const f = blobs[i]; if (!f) continue;
      const slot = to + it.slot.slice(from.length);
      await putFile({ ...f, key: fileKey(batchId, o.id, slot), at: Date.now() });
      const n2 = await upsertItem({ order_id: o.id, slot, file_name: it.file_name, w: it.w, h: it.h, rot: it.rot });
      if (it.adj) await patchItemAdj(n2.id, it.adj).catch(() => undefined);
      made.push({ ...n2, adj: it.adj ?? null });
    }
    setItems((c) => [...c, ...made]);
    toast(`Đã thêm thành ${n} món`);
  }
  /** nhân bản 1 bản của gói (Combo 1 → thêm Combo 2 giống hệt): tăng số lượng gói + chép ảnh (kèm xoay / căn chỉnh) sang bản mới.
      Các bản của gói khác nằm sau bị dời số thứ tự → chuyển ảnh của chúng theo cho đúng ô. */
  async function dupInstance(o: Order, inst: number) {
    const list = packsOf(o).flatMap((pq) => Array.from({ length: Math.max(1, pq.qty) }, () => pq.id)); // pack id của từng bản (theo thứ tự)
    const pid = list[inst - 1]; if (!pid) return;
    const nextPacks = packsOf(o).map((pq) => (pq.id === pid ? { ...pq, qty: pq.qty + 1, copies: pq.copies ? [...pq.copies, 1] : undefined } : pq));
    const next = nextPacks.flatMap((pq) => Array.from({ length: Math.max(1, pq.qty) }, () => pq.id));
    const pre = (i: number) => (i ? `p${i + 1}:` : "");
    const occ = (arr: string[], i: number) => arr.slice(0, i + 1).filter((x) => x === arr[i]).length;
    const findIdx = (arr: string[], id: string, n: number) => { let c = 0; for (let i = 0; i < arr.length; i++) if (arr[i] === id && ++c === n) return i; return -1; };
    const strip = (k: string) => k.replace(/^p\d+:/, "");
    const mine = items.filter((it) => it.order_id === o.id && !it.slot.startsWith("a:"));
    const byInst = (i: number) => mine.filter((it) => (i ? it.slot.startsWith(pre(i)) : !/^p\d+:/.test(it.slot)));
    const moves: { from: Item; to: string }[] = [];
    list.forEach((id, i) => { const j = findIdx(next, id, occ(list, i)); if (j !== i) for (const it of byInst(i)) moves.push({ from: it, to: pre(j) + strip(it.slot) }); });
    const newIdx = findIdx(next, pid, next.filter((x) => x === pid).length);
    const copies = byInst(inst - 1).map((it) => ({ from: it, to: pre(newIdx) + strip(it.slot) }));
    const all = [...moves, ...copies];
    // đọc hết file trước rồi mới ghi (tránh ghi đè lẫn nhau)
    const blobs = await Promise.all(all.map((m) => getFile(fileKey(batchId, o.id, m.from.slot))));
    await setOrder(o, { packs: nextPacks, package_id: nextPacks[0]?.id ?? null, qty: 1, unresolved: false });
    const targets = new Set(all.map((m) => m.to));
    const made: Item[] = [];
    for (const [i, m] of all.entries()) {
      const f = blobs[i]; if (!f) continue;
      await putFile({ ...f, key: fileKey(batchId, o.id, m.to), at: Date.now() });
      const it = await upsertItem({ order_id: o.id, slot: m.to, file_name: m.from.file_name, w: m.from.w, h: m.from.h, rot: m.from.rot });
      if (m.from.adj) await patchItemAdj(it.id, m.from.adj).catch(() => undefined);
      made.push({ ...it, adj: m.from.adj ?? null });
    }
    const stale = moves.map((m) => m.from.slot).filter((k) => !targets.has(k));
    for (const k of stale) { await delFile(fileKey(batchId, o.id, k)).catch(() => undefined); await deleteItem(o.id, k).catch(() => undefined); }
    setItems((c) => [...c.filter((x) => !(x.order_id === o.id && (targets.has(x.slot) || stale.includes(x.slot)))), ...made]);
    toast(`Đã nhân bản thành ${next.filter((x) => x === pid).length} bản`);
  }

  // ---------- ảnh ----------
  async function saveFile(o: Order, slot: string, f: File | Blob, name: string) {
    const k = fileKey(batchId, o.id, slot), at = Date.now();
    await putFile({ key: k, batch: batchId, blob: f, name, at });
    const d = await dims(f);
    const it = await upsertItem({ order_id: o.id, slot, file_name: name, w: d.w, h: d.h, rot: 0 });
    if (it.adj) { await patchItemAdj(it.id, null).catch(() => undefined); it.adj = null; } // ảnh mới → căn lại từ đầu
    setItems((c) => [...c.filter((x) => !(x.order_id === o.id && x.slot === slot)), it]);
    setThumbs((m) => { const n = { ...m }; delete n[k]; return n; });
  }
  async function removeFile(o: Order, slot: string) {
    await delFile(fileKey(batchId, o.id, slot)).catch(() => undefined);
    await deleteItem(o.id, slot).catch(() => undefined);
    setItems((c) => c.filter((x) => !(x.order_id === o.id && x.slot === slot)));
  }
  async function rotate(o: Order, slot: string) {
    const it = itemOf(o, slot);
    if (!it) return;
    const n = await upsertItem({ order_id: o.id, slot, file_name: it.file_name, w: it.w, h: it.h, rot: (it.rot + 90) % 360 });
    if (it.adj) await patchItemAdj(it.id, null).catch(() => undefined); // xoay → căn lại từ đầu
    setItems((c) => c.map((x) => (x.id === it.id ? { ...n, adj: null } : x)));
  }
  /** kéo ảnh từ ô này sang ô khác (cùng / khác đơn) → đổi chỗ */
  async function swap(a: { o: string; s: string }, b: { o: string; s: string }) {
    if (a.o === b.o && a.s === b.s) return;
    const [fa, fb] = await Promise.all([getFile(fileKey(batchId, a.o, a.s)), getFile(fileKey(batchId, b.o, b.s))]);
    const ia = items.find((i) => i.order_id === a.o && i.slot === a.s), ib = items.find((i) => i.order_id === b.o && i.slot === b.s);
    const put = async (to: { o: string; s: string }, f: typeof fa, it: Item | undefined) => {
      if (f && it) { await putFile({ ...f, key: fileKey(batchId, to.o, to.s), at: Date.now() }); return upsertItem({ order_id: to.o, slot: to.s, file_name: it.file_name, w: it.w, h: it.h, rot: it.rot }); }
      await delFile(fileKey(batchId, to.o, to.s)).catch(() => undefined); await deleteItem(to.o, to.s).catch(() => undefined); return null;
    };
    const [nb, na] = [await put(b, fa, ia), await put(a, fb, ib)];
    setItems((c) => [...c.filter((x) => !((x.order_id === a.o && x.slot === a.s) || (x.order_id === b.o && x.slot === b.s))), ...(nb ? [nb] : []), ...(na ? [na] : [])]);
    setThumbs((m) => { const n = { ...m }; delete n[fileKey(batchId, a.o, a.s)]; delete n[fileKey(batchId, b.o, b.s)]; return n; });
  }
  /** nhiều file lên 1 thẻ → xếp theo tên file, còn lại chọn tay */
  async function dropFiles(o: Order, all: File[], only?: (s: Slot) => boolean) {
    // chỉ nhận ảnh — bỏ thẳng file nhạc / video (mp3, wav, mp4…) và file khác
    const files = all.filter((f) => f.type.startsWith("image/") || IMG_RE.test(f.name));
    if (files.length < all.length) toast(`Bỏ qua ${all.length - files.length} file không phải ảnh (nhạc / video…)`);
    if (!files.length) return;
    // only: chỉ xếp vào các ô của 1 bản gói / 1 món (Drive theo từng bản)
    const ss = slotsFor(o).filter((s) => !only || only(s));
    const { placed, left } = assign(files, ss, packOf(o), new Set(items.filter((i) => i.order_id === o.id).map((i) => i.slot)));
    for (const p of placed) await saveFile(o, p.slot, p.file, p.file.name);
    if (left.length) setUnmatched((c) => [...c, { orderId: o.id, files: left }]);
    if (placed.length) toast(`Đã xếp ${placed.length} ảnh${left.length ? ` · ${left.length} ảnh cần chọn ô` : ""}`);
  }
  async function dropFolders(dt: DataTransfer) {
    const folders = await foldersFromDrop(dt).catch(() => [] as Folder[]);
    if (!folders.length) return toast("Không thấy thư mục con / file .zip có ảnh", "err");
    const to: Record<string, string> = {};
    for (const f of folders) {
      let best = "", score = 0;
      for (const o of orders) { const s = Math.max(similar(f.name, o.username), o.order_code ? similar(f.name, o.order_code) : 0); if (s > score) { score = s; best = o.id; } }
      to[f.name] = score >= 0.6 ? best : "";
    }
    setFolderMap({ folders, to });
  }

  const sels = orders.filter((o) => sel.has(o.id));
  const toggle = (id: string) => setSel((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chip = (on: boolean) => cx("h-8 rounded-full border px-3 text-[13px] font-medium", on ? "border-[#ff5fa2] bg-[#fff0f6] text-[#ff5fa2]" : "border-[#e5e5e7] bg-white text-[#52525b] hover:border-[#a1a1aa]");
  const count = (f: Filter) => orders.filter((o) => { const s = stat(o); return f === "all" || (f === "missing" && !s.full && !o.unresolved) || (f === "full" && s.full) || (f === "printed" && o.status === "printed") || (f === "unresolved" && (o.unresolved || !s.total)); }).length;

  if (err) return <div className="p-6"><p className="rounded-[8px] bg-[#fef2f2] px-3 py-2 text-[13px] text-[#b91c1c]">{err}</p></div>;
  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 pb-28 pt-5 md:px-6"
      onDragOver={(e) => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); } }}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={BAN_IN} className="inline-flex items-center gap-1 text-[13px] text-[#52525b] hover:text-[#ff5fa2]"><ArrowLeft size={15} /> Phiên in</Link>
        <h1 className="text-[20px] font-semibold">{batch?.name ?? "…"}</h1>
        {batch && (batch.status === "done" ? <Badge tone="green">Đã xong</Badge> : <Badge tone="amber">Đang làm</Badge>)}
        <span className="flex-1" />
        <Button variant="secondary" icon={<FileText size={15} />} disabled={!orders.length} onClick={async () => { const b = await pickingListPdf(sels.length ? sels : orders, packs, addons, [], `Danh sách soạn hàng · ${batch?.name ?? ""}`); openPdf(b); }}>In danh sách soạn hàng</Button>
        <Button variant="secondary" icon={<Settings size={15} />} onClick={() => setSettings(true)}>Quy tắc & món lẻ</Button>
        <Button icon={<Plus size={15} />} onClick={() => setImporting(true)}>Thêm đơn</Button>
      </div>
      {/* thả thư mục lớn / .zip */}
      <div onDragEnter={() => setDropOver(true)} onDragLeave={() => setDropOver(false)} onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setDropOver(false); dropFolders(e.dataTransfer); }}
        className={cx("mb-4 flex items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-dashed px-4 py-4 text-[13px]", dropOver ? "border-[#ff5fa2] bg-[#fff0f6] text-[#ff5fa2]" : "border-[#d4d4d8] bg-[#fafafa] text-[#52525b]")}>
        <FolderInput size={18} /> Thả 1 THƯ MỤC lớn (hoặc file .zip) vào đây — mỗi thư mục con trùng / gần trùng username hoặc mã đơn sẽ tự gán vào đơn đó
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {([["all", "Tất cả"], ["missing", "Thiếu ảnh"], ["full", "Đủ ảnh"], ["printed", "Đã in"], ["unresolved", "Chưa xác định"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setFilter(k)} className={chip(filter === k)}>{l} · {count(k)}</button>)}
        <label className="relative ml-auto">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#a1a1aa]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm username / mã đơn" className="h-9 w-[220px] rounded-[8px] border border-[#e5e5e7] bg-white pl-8 pr-2 text-[13px] outline-none focus:border-[#ff5fa2]" />
        </label>
        <Button size="sm" variant="secondary" icon={<Check size={14} />} onClick={() => setSel(new Set(orders.filter((o) => stat(o).full && o.status !== "printed").map((o) => o.id)))}>Chọn tất cả đơn đủ ảnh</Button>
        {sel.size > 0 && <Button size="sm" variant="secondary" icon={<ArrowRightLeft size={14} />} onClick={() => setMoving(true)}>Chuyển {sel.size} đơn sang phiên khác</Button>}
        {sel.size > 0 && <button type="button" onClick={() => setSel(new Set())} className="text-[13px] text-[#71717a] hover:text-[#18181b]">Bỏ chọn</button>}
      </div>
      {!orders.length && <p className="rounded-[12px] border border-dashed border-[#d4d4d8] bg-white p-8 text-center text-[14px] text-[#71717a]">Chưa có đơn — bấm “Thêm đơn” (file Excel Shopee, ảnh chụp màn hình hoặc nhập tay).</p>}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {shown.map((o) => (
          <OrderCard key={o.id} o={o} packs={packs} addons={addons} slots={slotsFor(o)} stat={stat(o)} batchId={batchId} thumbs={thumbs} itemOf={(s) => itemOf(o, s)}
            selected={sel.has(o.id)} onSelect={() => toggle(o.id)} onPatch={(v, rem) => setOrder(o, v, rem)}
            onMockup={(inst) => setMock({ o, inst })} onCopies={(inst, d) => setCopies(o, inst, d)} onDropSlot={(slot, f) => saveFile(o, slot, f, f.name)} onDropFiles={(fs) => dropFiles(o, fs)} onDrive={driveEnabled ? (only) => setDriveFor({ o, only }) : undefined} onDupAddon={(piece) => dupAddon(o, piece)} onDup={(inst) => dupInstance(o, inst)} onSwap={swap} onOpen={(s) => setViewer({ order: o, slot: s })}
            onDelete={async () => { if (await confirmDialog({ title: `Xoá đơn ${o.username || o.order_code}?`, confirmText: "Xoá", danger: true })) { for (const s of slotsFor(o)) await delFile(fileKey(batchId, o.id, s.key)).catch(() => undefined); await deleteOrder(o.id); setOrders((c) => c.filter((x) => x.id !== o.id)); } }} />
        ))}
      </div>

      {moving && <MoveDialog batchId={batchId} count={sels.length} onClose={() => setMoving(false)} onMove={async (to, name) => {
        const ids = sels.map((o) => o.id);
        // đơn chuyển sang nối tiếp cuối danh sách của phiên đích; ảnh trên máy đổi khoá theo phiên mới
        const base = Math.max(0, ...(await listOrders(to)).map((x) => x.seq));
        for (const [i, o] of sels.entries()) await patchOrder(o.id, { batch_id: to, seq: base + i + 1 });
        const n = await moveOrderFiles(batchId, to, ids).catch(() => 0);
        setOrders((c) => c.filter((x) => !sel.has(x.id)));
        setItems((c) => c.filter((x) => !sel.has(x.order_id)));
        setSel(new Set()); setMoving(false);
        toast(`Đã chuyển ${ids.length} đơn${n ? ` (${n} ảnh)` : ""} sang “${name}”`, "ok", { label: "Mở phiên đó", href: batchHref(to) });
      }} />}
      <PrintBar batch={batch} orders={orders} selected={sels} packs={packs} addons={addons} items={items} stat={stat} slotsFor={slotsFor}
        onBatch={setBatch} onOrders={(ids, v) => setOrders((c) => c.map((o) => (ids.includes(o.id) ? { ...o, ...v } : o)))} />

      {importing && <ImportModal packs={packs} addons={addons} rules={rules} existing={orders} onAdd={addOrders} onClose={() => setImporting(false)} />}
      {mock && <MockupModal o={mock.o} pack={packs.find((p) => p.id === packsOf(mock.o).flatMap((pq) => Array.from({ length: Math.max(1, pq.qty) }, () => pq.id))[mock.inst - 1]) ?? packOf(mock.o)} pre={mock.inst > 1 ? `p${mock.inst}:` : ""} batchId={batchId} items={items.filter((i) => i.order_id === mock.o.id)} onClose={() => setMock(null)} />}
      {settings && <SettingsModal packs={packs} rules={rules} addons={addons} onRules={setRules} onAddons={setAddons} onClose={() => setSettings(false)} />}
      {driveFor && <DriveImport onClose={() => setDriveFor(null)} onDone={(items, errors) => { const d = driveFor; setDriveFor(null); if (errors.length) toast(`Không tải được ${errors.length} ảnh: ${errors.slice(0, 2).join(" · ")}`, "err"); if (items.length) dropFiles(d.o, items.map((x) => x.file), d.only); }} />}
      {viewer && <Viewer o={viewer.order} slot={viewer.slot} batchId={batchId} item={itemOf(viewer.order, viewer.slot.key)} onClose={() => setViewer(null)}
        onReplace={(f) => saveFile(viewer.order, viewer.slot.key, f, f.name)} onRotate={() => rotate(viewer.order, viewer.slot.key)} onDelete={async () => { await removeFile(viewer.order, viewer.slot.key); setViewer(null); }}
        onAdj={async (a) => { const it = itemOf(viewer.order, viewer.slot.key); if (!it) return; try { await patchItemAdj(it.id, a); setItems((c) => c.map((x) => (x.id === it.id ? { ...x, adj: a } : x))); } catch (e) { toast(/adj/.test(String(e)) ? "Cần chạy supabase/migration_ban_in_adj.sql để lưu căn chỉnh ảnh." : String(e), "err"); } }} />}
      {unmatched[0] && (() => {
        const u = unmatched[0], o = orders.find((x) => x.id === u.orderId);
        if (!o) { setUnmatched((c) => c.slice(1)); return null; }
        return <UnmatchedModal o={o} files={u.files} slots={slotsFor(o)} filled={(s) => has(o, s)} guess={(name) => matchSlot(name, slotsFor(o), packOf(o))} onClose={() => setUnmatched((c) => c.slice(1))}
          onSave={async (pairs) => { for (const p of pairs) await saveFile(o, p.slot, p.file, p.file.name); setUnmatched((c) => c.slice(1)); }} />;
      })()}
      {folderMap && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/40 p-4" role="dialog" aria-modal>
          <div className="max-h-[90dvh] w-full max-w-[640px] overflow-y-auto rounded-[14px] bg-white p-5 shadow-xl">
            <p className="mb-1 text-[16px] font-semibold">Thư mục → đơn</p>
            <p className="mb-3 text-[12px] text-[#71717a]">Kiểm tra lại trước khi xếp ảnh. Thư mục không gán đơn sẽ bỏ qua.</p>
            <table className="w-full text-[13px]"><tbody>
              {folderMap.folders.map((f) => (
                <tr key={f.name} className="border-t border-[#efeff1]">
                  <td className="py-1.5 pr-2">{f.name} <span className="text-[11px] text-[#a1a1aa]">· {f.files.length} ảnh</span></td>
                  <td className="py-1.5"><select value={folderMap.to[f.name]} onChange={(e) => setFolderMap({ ...folderMap, to: { ...folderMap.to, [f.name]: e.target.value } })} className={cx("h-8 w-full rounded-[6px] border px-2", folderMap.to[f.name] ? "border-[#e5e5e7]" : "border-[#f59e0b] bg-[#fffbeb]")}>
                    <option value="">— bỏ qua —</option>
                    {orders.map((o) => <option key={o.id} value={o.id}>#{o.seq} {o.username}{o.order_code ? ` · ${o.order_code}` : ""}</option>)}
                  </select></td>
                </tr>
              ))}
            </tbody></table>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setFolderMap(null)}>Huỷ</Button>
              <Button onClick={async () => { const m = folderMap; setFolderMap(null); for (const f of m.folders) { const o = orders.find((x) => x.id === m.to[f.name]); if (o) await dropFiles(o, f.files); } }}>Xếp ảnh</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** khổ ô ảnh nhỏ theo hình dạng thật */
/** chọn phiên in đích (hoặc tạo phiên mới) để chuyển các đơn đang chọn */
function MoveDialog({ batchId, count, onClose, onMove }: { batchId: string; count: number; onClose: () => void; onMove: (to: string, name: string) => Promise<void> }) {
  const [list, setList] = useState<Batch[] | null>(null);
  const [to, setTo] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { listBatches().then((b) => setList(b.filter((x) => x.id !== batchId))).catch(() => setList([])); }, [batchId]);
  const go = async () => {
    setBusy(true);
    try {
      if (to === "new") { const b = await createBatch(name.trim() || `In ngày ${new Date().getDate()}/${new Date().getMonth() + 1}`); await onMove(b.id, b.name); }
      else { const b = list?.find((x) => x.id === to); if (b) await onMove(b.id, b.name); }
    } catch (e) { toast(e instanceof Error ? e.message : "Chuyển không được", "err"); }
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85dvh] w-full max-w-[440px] flex-col rounded-[14px] bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#efeff1] px-4 py-3">
          <p className="text-[15px] font-semibold">Chuyển {count} đơn sang phiên in</p>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[#f4f4f5]" aria-label="Đóng"><X size={18} /></button>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {!list ? <p className="p-3 text-[13px] text-[#71717a]">Đang tải...</p> : list.map((b) => (
            <label key={b.id} className={cx("flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2", to === b.id ? "bg-[#fff0f6]" : "hover:bg-[#fafafa]")}>
              <input type="radio" name="move-to" checked={to === b.id} onChange={() => setTo(b.id)} className="accent-[#ff5fa2]" />
              <span className="min-w-0 flex-1 truncate text-[14px]">{b.name}</span>
              {b.status === "done" ? <Badge tone="green">Đã xong</Badge> : <Badge tone="amber">Đang làm</Badge>}
            </label>
          ))}
          <label className={cx("flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2", to === "new" ? "bg-[#fff0f6]" : "hover:bg-[#fafafa]")}>
            <input type="radio" name="move-to" checked={to === "new"} onChange={() => setTo("new")} className="accent-[#ff5fa2]" />
            <span className="text-[14px] font-medium">+ Phiên in mới</span>
            {to === "new" && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên phiên" autoFocus className="h-8 min-w-0 flex-1 rounded-[8px] border border-[#e5e5e7] px-2 text-[13px] outline-none focus:border-[#ff5fa2]" />}
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-[#efeff1] px-4 py-3">
          <Button variant="secondary" onClick={onClose}>Huỷ</Button>
          <Button loading={busy} disabled={!to} onClick={go}>Chuyển</Button>
        </div>
      </div>
    </div>
  );
}

function tileStyle(s: Slot, H = 76) { return { height: H, width: Math.round((H * s.w) / s.h) }; }
function warn(s: Slot, it?: Item) {
  if (!it || !it.w) return null;
  const [w, h] = it.rot % 180 ? [it.h, it.w] : [it.w, it.h];
  const out: string[] = [];
  if (w < mmToPx(s.w) * 0.75 || h < mmToPx(s.h) * 0.75) out.push(`Độ phân giải thấp (${w}×${h}px, cần ~${mmToPx(s.w)}×${mmToPx(s.h)}px)`);
  if (Math.abs(w / h - s.w / s.h) / (s.w / s.h) > 0.03) out.push(`Sai tỉ lệ (${(w / h).toFixed(2)} ≠ ${(s.w / s.h).toFixed(2)}) — phần thừa sẽ bị cắt`);
  return out.length ? out : null;
}

function OrderCard({ o, packs, addons, slots, stat, batchId, thumbs, itemOf, selected, onSelect, onPatch, onMockup, onCopies, onDropSlot, onDropFiles, onDrive, onDupAddon, onDup, onSwap, onOpen, onDelete }: {
  o: Order; packs: Pack[]; addons: Addon[]; slots: Slot[]; stat: { total: number; n: number; full: boolean }; batchId: string; thumbs: Record<string, string>;
  itemOf: (s: string) => Item | undefined; selected: boolean; onSelect: () => void; onPatch: (v: Partial<Order>, rem?: { result: "package" | "addon"; id: string }) => void; onMockup: (inst: number) => void; onCopies: (inst: number, d: number) => void;
  onDropSlot: (slot: string, f: File) => void; onDropFiles: (fs: File[]) => void; onDrive?: (only: (s: Slot) => boolean) => void; onDupAddon: (piece: string) => void; onDup: (inst: number) => void; onSwap: (a: { o: string; s: string }, b: { o: string; s: string }) => void; onOpen: (s: Slot) => void; onDelete: () => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const bad = o.unresolved || !slots.length;
  const groups = slots.reduce<Record<string, Slot[]>>((m, s) => { (m[s.piece] ??= []).push(s); return m; }, {});
  // mỗi bản (Combo 1, Combo 2, Card 1…) = 1 hàng ô ảnh riêng
  const rows = Object.values(groups).reduce<{ label: string; inst: number; pieces: Slot[][] }[]>((acc, ss) => {
    const l = ss[0].instLabel ?? "", last = acc[acc.length - 1];
    if (last && last.label === l) last.pieces.push(ss); else acc.push({ label: l, inst: ss[0].inst ?? 0, pieces: [ss] });
    return acc;
  }, []);
  const setPacks = (v: { id: string; qty: number }[], rem?: { result: "package"; id: string }) => { const list = v.filter((x) => x.qty > 0); onPatch({ packs: list, package_id: list[0]?.id ?? null, qty: 1, unresolved: false }, rem); };
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); onDropFiles([...e.dataTransfer.files]); }}
      className={cx("rounded-[14px] border-2 bg-white p-3", bad ? "border-[#fca5a5]" : selected ? "border-[#ff5fa2]" : "border-[#e5e5e7]", o.status === "printed" && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-2">
        <input type="checkbox" checked={selected} onChange={onSelect} className="h-4 w-4 accent-[#ff5fa2]" aria-label="Chọn đơn" />
        <span className="text-[12px] text-[#a1a1aa]">#{o.seq}</span>
        <span className="min-w-0 truncate text-[15px] font-semibold" title={o.username}>{o.username || "(chưa có username)"}</span>
        {o.order_code && <span className="text-[12px] text-[#71717a]">{o.order_code}</span>}
        <span className="flex-1" />
        {o.status === "printed" ? <Badge tone="green">Đã in</Badge> : bad ? <Badge tone="amber">Chưa xác định</Badge> : stat.full ? <span className="rounded-full bg-[#dcfce7] px-2 py-0.5 text-[12px] font-semibold text-[#15803d]">Đủ ảnh {stat.n}/{stat.total}</span> : <span className="rounded-full bg-[#ffedd5] px-2 py-0.5 text-[12px] font-semibold text-[#c2410c]">Thiếu {stat.total - stat.n}</span>}
        <button type="button" onClick={onDelete} className="grid h-7 w-7 place-items-center rounded-[6px] text-[#a1a1aa] hover:bg-[#fef2f2] hover:text-[#dc2626]" aria-label="Xoá đơn"><Trash2 size={14} /></button>
      </div>
      {(o.product || o.variation) && <p className="mt-1 line-clamp-2 text-[12px] text-[#71717a]" title={`${o.product}\n${noMusic(o.variation)}`}>{noMusic(o.variation) || o.product}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {/* nhiều gói / đơn, mỗi gói có số lượng (mỗi bản = 1 hàng ô ảnh riêng) */}
        {packsOf(o).map((pq) => (
          <span key={pq.id} className="inline-flex h-7 items-center gap-0.5 rounded-full bg-[#eff6ff] pl-2.5 pr-1 text-[12px] font-medium text-[#1d4ed8]">
            {packs.find((p) => p.id === pq.id)?.name ?? "?"}
            <button type="button" onClick={() => setPacks(packsOf(o).map((x) => (x.id === pq.id ? { ...x, qty: x.qty - 1 } : x)))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#dbeafe]" aria-label="Bớt 1">−</button>
            <span className="w-4 text-center tabular-nums">{pq.qty}</span>
            <button type="button" onClick={() => setPacks(packsOf(o).map((x) => (x.id === pq.id ? { ...x, qty: x.qty + 1 } : x)))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#dbeafe]" aria-label="Thêm 1">+</button>
            <button type="button" onClick={() => setPacks(packsOf(o).filter((x) => x.id !== pq.id))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#dbeafe]" aria-label="Bỏ gói"><X size={11} /></button>
          </span>
        ))}
        <select value="" onChange={(e) => { const id = e.target.value; if (!id) return; const cur = packsOf(o); setPacks(cur.some((x) => x.id === id) ? cur.map((x) => (x.id === id ? { ...x, qty: x.qty + 1 } : x)) : [...cur, { id, qty: 1 }], { result: "package", id }); }}
          className={cx("h-7 rounded-full border px-2 text-[12px]", packsOf(o).length ? "border-dashed border-[#d4d4d8] text-[#52525b]" : "border-[#fca5a5] bg-[#fef2f2]")} aria-label="Thêm gói">
          <option value="">+ Gói</option>
          {packs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {[...new Set(o.addons)].map((id) => {
          const n = o.addons.filter((x) => x === id).length;
          return (
            <span key={id} className="inline-flex h-7 items-center gap-0.5 rounded-full bg-[#f4f4f5] pl-2.5 pr-1 text-[12px]">{addons.find((a) => a.id === id)?.name ?? "?"}
              <button type="button" onClick={() => { const i = o.addons.lastIndexOf(id); onPatch({ addons: o.addons.filter((_, k) => k !== i) }); }} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#e4e4e7]" aria-label="Bớt 1">−</button>
              <span className="w-4 text-center tabular-nums">{n}</span>
              <button type="button" onClick={() => onPatch({ addons: [...o.addons, id] })} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#e4e4e7]" aria-label="Thêm 1">+</button>
              <button type="button" onClick={() => onPatch({ addons: o.addons.filter((x) => x !== id) })} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#e4e4e7]" aria-label="Bỏ món"><X size={11} /></button>
            </span>
          );
        })}
        {adding ? (
          <select autoFocus onBlur={() => setAdding(false)} onChange={(e) => { if (e.target.value) onPatch({ addons: [...o.addons, e.target.value], unresolved: false }, { result: "addon", id: e.target.value }); setAdding(false); }} className="h-7 rounded-[8px] border border-[#e5e5e7] text-[12px]" defaultValue="">
            <option value="">— món —</option>{addons.filter((a) => a.is_active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        ) : <button type="button" onClick={() => setAdding(true)} className="h-7 rounded-full border border-dashed border-[#d4d4d8] px-2.5 text-[12px] text-[#52525b] hover:border-[#ff5fa2]">+ Món</button>}
      </div>
      {slots.length > 0 ? (
        <div className="mt-3 space-y-2.5">
         {rows.map((row, ri) => (
          <div key={ri} className={cx(rows.length > 1 && "border-t border-[#f4f4f5] pt-2 first:border-0 first:pt-0")}>
          {(rows.length > 1 || row.inst > 0) && (
            <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-[#3f3f46]">{row.label}
              {/* món lẻ: +N (thêm 1 món giống hệt, chép ảnh) · nhân bản · Drive */}
              {row.inst >= 100 && (() => {
                const piece = row.pieces[0][0].piece, aid = piece.split(":")[1], n = o.addons.filter((x) => x === aid).length;
                return (<>
                  <button type="button" onClick={() => onDupAddon(piece)} title="Thêm 1 món giống hệt (chép ảnh)" className="h-5 rounded-full border border-[#fbcfe8] px-1.5 text-[11px] font-bold tabular-nums text-[#ff5fa2] hover:bg-[#fff0f6]">+{n}</button>
                  <button type="button" onClick={() => onDupAddon(piece)} title="Nhân bản thành món riêng (chép ảnh, sửa được)" aria-label="Nhân bản" className="grid h-5 w-5 place-items-center rounded-[4px] text-[#71717a] hover:bg-[#f4f4f5] hover:text-[#18181b]"><Copy size={12} /></button>
                  {onDrive && <button type="button" onClick={() => onDrive((x) => x.piece === piece)} title="Ảnh từ link Google Drive cho món này" aria-label="Ảnh từ Google Drive" className="grid h-5 w-5 place-items-center rounded-[4px] text-[#71717a] hover:bg-[#f4f4f5] hover:text-[#18181b]"><HardDrive size={12} /></button>}
                </>);
              })()}
              {row.inst > 0 && row.inst < 100 && (() => {
                const n = copiesOf(o)[row.inst - 1] ?? 1;
                return (<>
                  {/* số bản in giống hệt: +1 → +2… (bấm − để bớt) */}
                  <span className="inline-flex items-center overflow-hidden rounded-full border border-[#fbcfe8] text-[#ff5fa2]">
                    {n > 1 && <button type="button" onClick={() => onCopies(row.inst, -1)} title="Bớt 1 bản in" aria-label="Bớt 1 bản in" className="grid h-5 w-5 place-items-center hover:bg-[#fff0f6]">−</button>}
                    <button type="button" onClick={() => onCopies(row.inst, 1)} title="In thêm 1 bản giống hệt" className="h-5 px-1.5 text-[11px] font-bold tabular-nums hover:bg-[#fff0f6]">+{n}</button>
                  </span>
                  <button type="button" onClick={() => onDup(row.inst)} title="Nhân bản thành bản riêng (chép ảnh, sửa được)" aria-label="Nhân bản" className="grid h-5 w-5 place-items-center rounded-[4px] text-[#71717a] hover:bg-[#f4f4f5] hover:text-[#18181b]"><Copy size={12} /></button>
                  {onDrive && <button type="button" onClick={() => onDrive((x) => x.inst === row.inst)} title="Ảnh từ link Google Drive cho bản này" aria-label="Ảnh từ Google Drive" className="grid h-5 w-5 place-items-center rounded-[4px] text-[#71717a] hover:bg-[#f4f4f5] hover:text-[#18181b]"><HardDrive size={12} /></button>}
                  <button type="button" onClick={() => onMockup(row.inst)} title="Xem mockup bản này" aria-label="Xem mockup" className="grid h-5 w-5 place-items-center rounded-[4px] text-[#71717a] hover:bg-[#f4f4f5] hover:text-[#18181b]"><Box size={12} /></button>
                </>);
              })()}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
          {row.pieces.map((ss) => (
            <div key={ss[0].piece} className="flex flex-wrap gap-1.5">
              {ss.map((s) => {
                const k = fileKey(batchId, o.id, s.key), it = itemOf(s.key), url = thumbs[k], w = warn(s, it);
                return (
                  <figure key={s.key} className="text-center">
                    <div draggable={!!url} onDragStart={(e) => { e.dataTransfer.setData(DRAG, JSON.stringify({ o: o.id, s: s.key })); e.dataTransfer.effectAllowed = "move"; }}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(s.key); }} onDragLeave={() => setOver(null)}
                      onDrop={(e) => {
                        e.preventDefault(); e.stopPropagation(); setOver(null);
                        const from = e.dataTransfer.getData(DRAG);
                        if (from) return onSwap(JSON.parse(from), { o: o.id, s: s.key });
                        const fs = [...e.dataTransfer.files];
                        if (fs.length === 1) onDropSlot(s.key, fs[0]); else if (fs.length) onDropFiles(fs);
                      }}
                      onClick={() => (url ? onOpen(s) : (document.getElementById(`up-${o.id}-${s.key}`) as HTMLInputElement | null)?.click())}
                      title={w?.join("\n") ?? s.label}
                      className={cx("relative cursor-pointer overflow-hidden border-[1.5px] bg-[#f4f4f5]", s.shape === "disc" ? "rounded-full" : s.shape === "rounded" ? "rounded-[8px]" : "rounded-[3px]", over === s.key ? "border-[#ff5fa2]" : url ? (w ? "border-[#f59e0b]" : "border-[#e5e5e7]") : "border-dashed border-[#d4d4d8]")}
                      style={tileStyle(s)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {url ? <img src={url} alt="" className="h-full w-full object-cover" style={{ transform: it?.rot && !it.adj ? `rotate(${it.rot}deg)` : undefined }} draggable={false} />
                        : <span className="grid h-full place-items-center text-[#a1a1aa]"><Upload size={14} /></span>}
                      {url && <span className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 0 ${Math.max(1, (BLEED_MM / s.h) * 76)}px rgba(255,255,255,0.55)` }} />}
                      {s.shape === "disc" && <span className="pointer-events-none absolute left-1/2 top-1/2 h-[13%] w-[13%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#d4d4d8] bg-white" />}
                      {w && <AlertTriangle size={13} className="absolute right-0.5 top-0.5 text-[#f59e0b] drop-shadow" />}
                      <input id={`up-${o.id}-${s.key}`} type="file" accept="image/*" className="sr-only" onClick={(e) => e.stopPropagation()} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onDropSlot(s.key, f); }} />
                    </div>
                    <figcaption className="mt-0.5 max-w-[110px] truncate text-[10px] text-[#71717a]">{s.instLabel && s.label.startsWith(`${s.instLabel} · `) ? s.label.slice(s.instLabel.length + 3) : s.label}</figcaption>
                  </figure>
                );
              })}
            </div>
          ))}
          </div>
          </div>
         ))}
        </div>
      ) : <p className="mt-3 rounded-[8px] bg-[#fef2f2] px-3 py-2 text-[12px] text-[#b91c1c]">Chưa xác định cần in gì — chọn Gói hoặc thêm Món lẻ.</p>}
    </div>
  );
}

/** xem to 1 ô: lớp phủ đường cắt + lề tràn, Thay ảnh · Xoay 90° · Xoá */
function Viewer({ o, slot, batchId, item, onClose, onReplace, onRotate, onDelete, onAdj }: {
  o: Order; slot: Slot; batchId: string; item?: Item; onClose: () => void; onReplace: (f: File) => void; onRotate: () => void; onDelete: () => void; onAdj: (a: Adj | null) => void;
}) {
  // xem trước ĐÚNG khung in (không lề tràn, không nét cắt) · kéo để xê dịch · phóng to (không nhỏ hơn khung) · lưu khi thả tay
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [adj, setAdj] = useState<Adj>(item?.adj ?? { x: 0, y: 0, z: 1 });
  const cv = useRef<HTMLCanvasElement>(null), inRef = useRef<HTMLInputElement>(null), drag = useRef<{ x: number; y: number; a: Adj } | null>(null), saveT = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { setAdj(item?.adj ?? { x: 0, y: 0, z: 1 }); }, [item?.id, item?.rot, item?.file_name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let off = false;
    getFile(fileKey(batchId, o.id, slot.key)).then(async (f) => { if (f && !off) setBmp(await createImageBitmap(f.blob).catch(() => null)); });
    return () => { off = true; };
  }, [batchId, o.id, slot.key, item?.file_name]);
  const CW = 1000, CH = Math.round((CW * slot.h) / slot.w);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const x = c.getContext("2d")!; x.fillStyle = "#f4f4f5"; x.fillRect(0, 0, CW, CH);
    if (bmp) drawAdj(x, bmp, CW, CH, item?.rot ?? 0, adj);
  }, [bmp, adj, item?.rot, CH]);
  // kẹp dịch theo phóng hiện tại (giống drawAdj) để lưu số đúng
  const clampAdj = (a: Adj): Adj => {
    if (!bmp) return a;
    const r = item?.rot ?? 0, swap = (r / 90) % 2 === 1, bw = swap ? bmp.height : bmp.width, bh = swap ? bmp.width : bmp.height;
    const z = Math.max(1, Math.min(5, a.z)), k = Math.max(CW / bw, CH / bh) * z, mx = (bw * k - CW) / 2 / CW, my = (bh * k - CH) / 2 / CH;
    return { z, x: Math.max(-mx, Math.min(mx, a.x)), y: Math.max(-my, Math.min(my, a.y)), ...(a.e ? { e: Math.max(0, Math.min(0.15, a.e)) } : {}) };
  };
  const commit = (a: Adj) => { clearTimeout(saveT.current); saveT.current = setTimeout(() => onAdj(a.z === 1 && !a.x && !a.y && !a.e ? null : a), 300); };
  const set = (a: Adj, save = false) => { const c = clampAdj(a); setAdj(c); if (save) commit(c); };
  const w = warn(slot, item);
  // bìa sau: 2 nếp gấp gáy (mặt trong thêm spine) — giống mẫu Back cover
  const folds = slot.group === "back" ? (slot.side === 1 ? [BACK_FOLD, BACK_FOLD + BACK_SPINE, BACK_W - BACK_FOLD] : [BACK_FOLD, BACK_W - BACK_FOLD]) : [];
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-[760px] rounded-[14px] bg-white p-4 shadow-xl">
        <div className="mb-2 flex items-center gap-2"><p className="text-[15px] font-semibold">#{o.seq} {o.username} · {slot.label}</p><span className="text-[12px] text-[#a1a1aa]">{item?.file_name} · {item?.w}×{item?.h}px</span>
          <button type="button" onClick={onClose} className="ml-auto grid h-8 w-8 place-items-center rounded-[6px] hover:bg-[#f4f4f5]" aria-label="Đóng"><X size={16} /></button></div>
        <div className="mx-auto max-h-[64dvh]" style={{ aspectRatio: `${slot.w} / ${slot.h}`, maxWidth: `min(100%, calc(64dvh * ${slot.w / slot.h}))` }}>
          <div className={cx("relative h-full w-full touch-none overflow-hidden bg-[#f4f4f5]", slot.shape === "disc" && "rounded-full", slot.shape === "rounded" && "rounded-[6%]")}>
            <canvas ref={cv} width={CW} height={CH} className="block h-full w-full cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, a: adj }; }}
              onPointerMove={(e) => { const d = drag.current; if (!d) return; const r = e.currentTarget.getBoundingClientRect(); set({ ...d.a, x: d.a.x + (e.clientX - d.x) / r.width, y: d.a.y + (e.clientY - d.y) / r.height }); }}
              onPointerUp={() => { if (drag.current) { drag.current = null; commit(adj); } }}
              onWheel={(e) => set({ ...adj, z: adj.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06) }, true)} />
            {folds.map((f, i) => (
              <span key={i} className="pointer-events-none absolute inset-y-0 border-l border-dashed border-white/90 mix-blend-difference" style={{ left: `${(f / slot.w) * 100}%` }}>
                <span className="absolute left-1 top-1 whitespace-nowrap rounded-[3px] bg-black/55 px-1 text-[10px] text-white">{slot.side === 1 && i === 1 ? "spine" : "gáy"}</span>
              </span>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-[#52525b]">
          <span>Phóng to</span>
          <input type="range" min={1} max={5} step={0.01} value={adj.z} onChange={(e) => set({ ...adj, z: Number(e.target.value) }, true)} className="w-40 accent-[#ff5fa2]" />
          <span className="tabular-nums">{Math.round(adj.z * 100)}%</span>
          <button type="button" onClick={() => set({ x: 0, y: 0, z: 1 }, true)} className="font-medium text-[#ff5fa2]">Căn lại</button>
        </div>
        {/* Mở rộng lề: thu ảnh vào trong, lề ngoài lấp bằng ảnh phản chiếu ở mép — chữ sát mép lùi vào trong */}
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[12px] text-[#52525b]">
          <button type="button" onClick={() => set({ ...adj, e: (adj.e ?? 0) ? 0 : 3 / slot.w }, true)}
            className={cx("rounded-full border px-3 py-1 font-semibold", adj.e ? "border-[#ff5fa2] bg-[#fff0f6] text-[#ff5fa2]" : "border-[#e5e5e7] text-[#3f3f46] hover:border-[#ff5fa2]")}>Extended</button>
          <span>Lùi vào</span>
          <input type="range" min={0} max={8} step={0.5} value={Math.round((adj.e ?? 0) * slot.w * 2) / 2} onChange={(e) => set({ ...adj, e: Number(e.target.value) / slot.w }, true)} className="w-32 accent-[#ff5fa2]" />
          <span className="tabular-nums">{Math.round((adj.e ?? 0) * slot.w * 2) / 2} mm</span>
          <span className="text-[#a1a1aa]">Thu ảnh vào trong, lề ngoài lấp bằng ảnh phản chiếu ở mép — chữ sát mép không bị cắt</span>
          <span className="text-[#a1a1aa]">Kéo ảnh để xê dịch · lăn chuột để phóng (không nhỏ hơn khung){folds.length ? " · nét đứt = nếp gấp gáy" : ""}</span>
        </div>
        {w && <p className="mt-1 text-[12px] font-medium text-[#b45309]">{w.join(" · ")}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => inRef.current?.click()}>Thay ảnh</Button>
          <Button variant="secondary" icon={<RotateCw size={14} />} onClick={onRotate}>Xoay 90°</Button>
          <Button variant="secondary" className="!text-[#dc2626]" icon={<Trash2 size={14} />} onClick={onDelete}>Xoá</Button>
          <input ref={inRef} type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onReplace(f); }} />
        </div>
      </div>
    </div>
  );
}

/** file không nhận ra ô → chọn ô cho từng file */
function UnmatchedModal({ o, files, slots, filled, guess, onSave, onClose }: { o: Order; files: File[]; slots: Slot[]; filled: (s: string) => boolean; guess: (name: string) => string | null; onSave: (p: { file: File; slot: string }[]) => Promise<void>; onClose: () => void }) {
  // gợi ý sẵn ô theo tên file (vd "T5" → Trang 5, kể cả ô đã có ảnh → thay ảnh cũ); không nhận ra → để trống. Mỗi ô chỉ 1 ảnh.
  const [pick, setPick] = useState<Record<number, string>>(() => {
    const used = new Set<string>(), out: Record<number, string> = {};
    files.forEach((f, i) => {
      const k = guess(f.name);
      const c = k ? (k.startsWith("a:") ? [k] : slots.filter((x) => x.key === k || x.key.endsWith(`:${k}`)).map((x) => x.key)) : [];
      const key = c.find((x) => !used.has(x)) ?? "";
      if (key) used.add(key);
      out[i] = key;
    });
    return out;
  });
  // chọn 1 ô đã gán cho ảnh khác → ảnh kia về "bỏ qua" (tránh 2 ảnh đè cùng 1 ô)
  const choose = (i: number, v: string) => setPick((c) => { const n: Record<number, string> = {}; for (const [k, x] of Object.entries(c)) n[Number(k)] = v && x === v ? "" : x; n[i] = v; return n; });
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/40 p-4" role="dialog" aria-modal>
      <div className="max-h-[90dvh] w-full max-w-[640px] overflow-y-auto rounded-[14px] bg-white p-5 shadow-xl">
        <p className="mb-1 text-[16px] font-semibold">Chọn ô cho {files.length} ảnh · #{o.seq} {o.username}</p>
        <p className="mb-3 text-[12px] text-[#71717a]">Tên file không nhận ra (hoặc ô đã có ảnh). Chọn ô cho từng ảnh, để trống thì bỏ qua.</p>
        <ul className="space-y-2">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={urls[i]} alt="" className="h-12 w-12 rounded-[4px] object-cover" />
              <span className="min-w-0 flex-1 truncate text-[13px]" title={f.name}>{f.name}</span>
              <select value={pick[i]} onChange={(e) => choose(i, e.target.value)} className="h-8 rounded-[6px] border border-[#e5e5e7] px-2 text-[13px]">
                <option value="">— bỏ qua —</option>
                {slots.map((s) => { const by = Object.entries(pick).find(([k, x]) => x === s.key && Number(k) !== i); return <option key={s.key} value={s.key}>{s.label}{filled(s.key) ? " (thay ảnh cũ)" : ""}{by ? ` ← đang chọn cho ${files[Number(by[0])].name}` : ""}</option>; })}
              </select>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Bỏ qua</Button><Button onClick={() => onSave(files.map((file, i) => ({ file, slot: pick[i] })).filter((p) => p.slot))}>Xếp vào ô</Button></div>
      </div>
    </div>
  );
}
