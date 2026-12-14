"use client";
/* "Khoá trang chủ": lớp phủ kín màn hình (gắn thẳng vào <body> để che cả header / menu) cho khách, chỉ có nút "Đăng nhập" (admin).
   Admin đã đăng nhập → bỏ lớp phủ, xem trang chủ bình thường. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";

export function HomeLock({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const sb = createClient();
    sb.auth.getUser().then(({ data }) => { if (data.user) sb.rpc("is_admin").then(({ data: a }) => setAdmin(a === true)); });
  }, []);
  // khoá cuộn trang phía sau khi đang phủ
  useEffect(() => { if (admin) return; const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = o; }; }, [admin]);
  if (admin) return null;
  const overlay = (
    <div className="fixed inset-0 z-[2147483000] flex overflow-auto bg-[#f7f7f8]">
      {children}
      {/* chỉ đăng nhập (admin) — không có đăng ký */}
      <a href="/admin/login" className="absolute right-4 top-4 inline-flex h-10 items-center rounded-[10px] border border-[#e5e5e7] bg-white px-4 text-[14px] font-semibold text-[#18181b] shadow-sm hover:bg-[#f4f4f5]">Đăng nhập</a>
    </div>
  );
  // trước khi gắn vào body: vẫn phủ (tránh lộ menu trong tích tắc)
  return mounted ? createPortal(overlay, document.body) : overlay;
}
