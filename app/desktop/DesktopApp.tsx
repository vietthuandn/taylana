"use client";
/* App Windows "Taylana": khung hồng – đen + Bàn in (dữ liệu trên máy). Gói CD tự quản lý ở "Cài đặt app" (web lấy từ sản phẩm CD),
   kèm sao lưu / khôi phục và nhập file cài đặt xuất từ web (Bàn in → Cài đặt → "Xuất cho app Windows"). */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Database, Plus, Settings, Trash2, Upload, X } from "lucide-react";
import { BanIn } from "@/app/admin/(panel)/ban-in/BanIn";
import { exportData, importData, listPacks, savePacks, type Backup } from "@/lib/printShop/localDb";
import { BAN_IN, bridge } from "@/lib/printShop/desktop";
import type { Pack } from "@/lib/printShop/types";
import { AdminOverlays } from "@/components/ui/kit";
import { Button, toast } from "@/components/admin/ui";
import { cx } from "@/components/admin/styles";

export function DesktopApp() {
  const [packs, setPacks] = useState<Pack[] | null>(null);
  const [settings, setSettings] = useState(false);
  const inBatch = !!useSearchParams().get("phien");
  const load = useCallback(() => listPacks().then(setPacks).catch(() => setPacks([])), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="min-h-dvh bg-[#f7f7f8]" style={{ "--c-primary": "#ff5fa2", "--admin-sb": "0px" } as React.CSSProperties}>
      <header className="sticky top-0 z-40 flex h-12 items-center gap-3 bg-[#0a0a0a] px-4 text-white">
        <Link href={BAN_IN} className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/taylana-app.svg" alt="" className="h-7 w-7" />
          <span className="text-[16px] font-bold tracking-tight">Taylana</span>
          <span className="rounded-full bg-[#ff5fa2] px-2 py-0.5 text-[11px] font-semibold">Bàn in</span>
        </Link>
        <span className="flex-1" />
        <span className="text-[11px] text-[#71717a]">Dữ liệu lưu trên máy này{bridge()?.version ? ` · v${bridge()!.version}` : ""}</span>
        {!inBatch && <button type="button" onClick={() => setSettings(true)} className="inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] text-[#e4e4e7] hover:bg-[#27272a] hover:text-[#ff5fa2]"><Settings size={15} /> Cài đặt app</button>}
      </header>
      {packs ? <BanIn packs={packs} /> : <p className="p-8 text-center text-[13px] text-[#71717a]">Đang mở…</p>}
      {settings && packs && <AppSettings packs={packs} onClose={() => { setSettings(false); load(); }} />}
      <AdminOverlays />
    </div>
  );
}

const FRONTS = [0, 1, 2, 4, 8, 12, 16, 20, 24];
function AppSettings({ packs, onClose }: { packs: Pack[]; onClose: () => void }) {
  const [tab, setTab] = useState<"packs" | "data">("packs");
  const [list, setList] = useState<Pack[]>(packs);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = (i: number, v: Partial<Pack>) => setList((l) => l.map((p, k) => (k === i ? { ...p, ...v } : p)));
  const inp = "h-8 rounded-[6px] border border-[#e5e5e7] bg-white px-2 text-[13px] outline-none focus:border-[#ff5fa2]";
  const tabBtn = (on: boolean) => cx("h-8 rounded-[8px] px-3 text-[13px] font-medium", on ? "bg-[#0a0a0a] text-white" : "text-[#52525b] hover:bg-[#f4f4f5]");
  async function backup() {
    const b = await exportData("full");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
    a.download = `taylana-sao-luu-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  }
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[90dvh] w-full max-w-[760px] flex-col overflow-hidden rounded-[14px] bg-white shadow-xl">
        <div className="flex items-center gap-2 bg-[#0a0a0a] px-5 py-3 text-white">
          <Settings size={16} className="text-[#ff5fa2]" />
          <p className="text-[15px] font-semibold">Cài đặt app</p>
          <button type="button" onClick={onClose} className="ml-auto grid h-8 w-8 place-items-center rounded-[6px] hover:bg-[#27272a]" aria-label="Đóng"><X size={16} /></button>
        </div>
        <div className="flex gap-1 border-b border-[#efeff1] px-4 py-2">
          <button type="button" className={tabBtn(tab === "packs")} onClick={() => setTab("packs")}>Gói CD</button>
          <button type="button" className={tabBtn(tab === "data")} onClick={() => setTab("data")}>Sao lưu & nhập dữ liệu</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === "packs" ? (
            <>
              <p className="mb-3 text-[12px] text-[#71717a]">Mỗi gói quyết định các ô ảnh của đơn: số trang bìa trước / booklet (4 trang trở lên = booklet), số mặt bìa sau, có mặt đĩa hay không.</p>
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-[12px] text-[#71717a]"><th className="p-1.5">Tên gói</th><th className="p-1.5">Bìa trước / booklet</th><th className="p-1.5">Bìa sau</th><th className="p-1.5">Mặt đĩa</th><th className="w-8" /></tr></thead>
                <tbody>
                  {list.map((p, i) => (
                    <tr key={p.id} className="border-t border-[#f4f4f5]">
                      <td className="p-1.5"><input value={p.name} onChange={(e) => set(i, { name: e.target.value })} className={cx(inp, "w-full")} /></td>
                      <td className="p-1.5"><select value={p.front} onChange={(e) => set(i, { front: Number(e.target.value) })} className={inp}>{FRONTS.map((n) => <option key={n} value={n}>{n === 0 ? "Không" : n === 1 ? "1 mặt" : n === 2 ? "2 mặt" : `Booklet ${n} trang`}</option>)}</select></td>
                      <td className="p-1.5"><select value={p.back} onChange={(e) => set(i, { back: Number(e.target.value) })} className={inp}><option value={0}>Không</option><option value={1}>1 mặt</option><option value={2}>2 mặt</option></select></td>
                      <td className="p-1.5"><input type="checkbox" checked={p.disc} onChange={(e) => set(i, { disc: e.target.checked })} className="accent-[#ff5fa2]" /></td>
                      <td className="p-1.5"><button type="button" onClick={() => setList((l) => l.filter((_, k) => k !== i))} className="grid h-8 w-8 place-items-center rounded-[6px] text-[#a1a1aa] hover:bg-[#fef2f2] hover:text-[#dc2626]" aria-label="Xoá gói"><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 flex justify-between">
                <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setList((l) => [...l, { id: crypto.randomUUID(), name: "Gói mới", front: 1, back: 1, disc: true }])}>Thêm gói</Button>
                <Button size="sm" loading={busy} onClick={async () => { setBusy(true); try { await savePacks(list.filter((p) => p.name.trim())); toast("Đã lưu gói CD"); } catch (e) { toast(e instanceof Error ? e.message : "Lỗi", "err"); } setBusy(false); }}>Lưu gói</Button>
              </div>
            </>
          ) : (
            <div className="space-y-4 text-[13px]">
              <div className="rounded-[12px] border border-[#e5e5e7] p-4">
                <p className="mb-1 font-semibold">Sao lưu</p>
                <p className="mb-3 text-[12px] text-[#71717a]">Lưu toàn bộ phiên in, đơn, gói CD, quy tắc, món in lẻ ra 1 file .json. <b>Không gồm ảnh</b> (ảnh nằm trong bộ nhớ của app).</p>
                <Button size="sm" variant="secondary" icon={<Database size={14} />} onClick={backup}>Tải file sao lưu</Button>
              </div>
              <div className="rounded-[12px] border border-[#e5e5e7] p-4">
                <p className="mb-1 font-semibold">Khôi phục / nhập cài đặt từ web</p>
                <p className="mb-3 text-[12px] text-[#71717a]">Chọn file sao lưu của app, hoặc file <b>taylana-cai-dat.json</b> tải từ web (Bàn in → Cài đặt → “Xuất cho app Windows”) để có sẵn gói CD, quy tắc quy đổi, món in lẻ. Dữ liệu cùng mã được ghi đè, dữ liệu khác giữ nguyên.</p>
                <Button size="sm" icon={<Upload size={14} />} onClick={() => file.current?.click()}>Chọn file .json</Button>
                <input ref={file} type="file" accept=".json,application/json" className="sr-only" onChange={async (e) => {
                  const f = e.target.files?.[0]; e.target.value = "";
                  if (!f) return;
                  try { const n = await importData(JSON.parse(await f.text()) as Backup); toast(`Đã nhập ${n} mục`); setList(await listPacks()); }
                  catch (err) { toast(err instanceof Error ? err.message : "File không đọc được", "err"); }
                }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
