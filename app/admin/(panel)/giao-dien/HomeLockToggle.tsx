"use client";
/* Giao diện → Trang chủ: "Khoá trang chủ" — bật thì trang chủ (/) chỉ hiện trang đơn giản "không tồn tại, liên hệ admin"
   (không header, không nút điều hướng). Các trang khác vẫn mở bình thường khi tiệm gửi đúng link. Admin vào bằng /admin.
   Lưu site_settings.home_locked (chưa có = đang khoá). */
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { revalidatePublic } from "@/app/admin/actions";
import { Toggle, toast } from "@/components/admin/ui";

export function HomeLockToggle() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { createClient().from("site_settings").select("value").eq("key", "home_locked").maybeSingle().then(({ data }) => setOn(data?.value !== false)); }, []);
  async function set(v: boolean) {
    setOn(v);
    const { error } = await createClient().from("site_settings").upsert({ key: "home_locked", value: v, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) { setOn(!v); return toast(error.message, "err"); }
    await revalidatePublic(["/"], true);
    toast(v ? "Đã khoá trang chủ" : "Đã mở trang chủ");
  }
  return (
    <div className="mb-5 rounded-[12px] border border-[#e5e5e7] bg-white p-4">
      {on !== null && <Toggle checked={on} onChange={set} label="Khoá trang chủ" />}
      <p className="mt-1.5 text-[12px] text-[#71717a]">Bật: trang chủ chỉ hiện “Trang không tồn tại — liên hệ admin”, không có menu / nút điều hướng. Các trang khác vẫn vào được khi bạn gửi đúng link. Admin vào bằng /admin.</p>
    </div>
  );
}
