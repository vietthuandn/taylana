"use client";

/* Giao diện tối giản (giống Admin) cho các trang khách — trừ Trang chủ và Custom CD. */
import { usePathname } from "next/navigation";
import { AdminOverlays } from "@/components/ui/kit";

const KEEP_OLD = ["/custom-cd", "/thiet-ke/cd"]; // trình chỉnh thiết kế: giữ giao diện riêng
// các trang XEM đơn giản đổi nền theo skin Y2K (trang thiết kế, hướng dẫn, đặt đơn… giữ nguyên)
const Y2K_PAGES = ["/thiet-ke", "/lien-he", "/ve-chung-toi", "/san-pham", "/don-hang-cua-toi"];

export function SiteSkin({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (KEEP_OLD.some((p) => path === p || path.startsWith(p + "/"))) return <>{children}</>;
  return (
    <div data-y2k-page={Y2K_PAGES.includes(path) ? "" : undefined} className="ui-clean flex flex-1 flex-col pb-6 has-[[data-fit-screen]]:pb-0 md:has-[[data-fit-screen]]:min-h-0">
      {children}
      <AdminOverlays />
    </div>
  );
}
