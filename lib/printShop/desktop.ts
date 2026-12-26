/* App Windows "Taylana" (thư mục desktop/): build với NEXT_PUBLIC_DESKTOP=1 → Bàn in chạy HOÀN TOÀN trên máy
   (dữ liệu ở IndexedDB — lib/printShop/localDb, không Supabase, không đăng nhập), trang ở /desktop.
   window.taylana: cầu nối sang Electron (desktop/preload.js) — danh sách máy in + in thẳng với cài đặt đã chọn. */
export const DESKTOP = process.env.NEXT_PUBLIC_DESKTOP === "1";
/** đường dẫn trang Bàn in (web: /admin/ban-in · app: /desktop) */
export const BAN_IN = DESKTOP ? "/desktop" : "/admin/ban-in";
export const batchHref = (id: string) => `${BAN_IN}?phien=${id}`;

export type PrinterInfo = { name: string; displayName: string; isDefault: boolean };
export type PrintJob = {
  pages: ArrayBuffer[]; // mỗi tờ = 1 ảnh JPEG đã dựng sẵn đúng khổ giấy
  widthMm: number; heightMm: number;
  printer: string; copies: number; color: boolean; dialog: boolean; // dialog = mở hộp thoại in của Windows thay vì in thẳng
};
export type Bridge = {
  printers: () => Promise<PrinterInfo[]>;
  print: (job: PrintJob) => Promise<{ ok: boolean; error?: string }>;
  version: string;
};
export const bridge = (): Bridge | null => (typeof window !== "undefined" ? ((window as unknown as { taylana?: Bridge }).taylana ?? null) : null);
