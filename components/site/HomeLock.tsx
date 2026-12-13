"use client";
/* "Khoá trang chủ": lớp phủ kín màn hình (che header + nội dung) cho khách. Admin đã đăng nhập → bỏ lớp phủ, xem trang chủ bình thường. */
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function HomeLock({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(({ data }) => { if (data.user) sb.rpc("is_admin").then(({ data: a }) => setAdmin(a === true)); });
  }, []);
  if (admin) return null;
  return <div className="fixed inset-0 z-[100] flex overflow-auto">{children}</div>;
}
