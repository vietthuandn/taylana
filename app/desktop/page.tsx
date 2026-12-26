import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DESKTOP } from "@/lib/printShop/desktop";
import { DesktopApp } from "./DesktopApp";

export const metadata = { title: "Taylana · Bàn in", icons: { icon: [{ url: "/taylana-app.svg", type: "image/svg+xml" }] } };

// App Windows "Taylana" (desktop/): Bàn in chạy hoàn toàn trên máy. Bản web (không có NEXT_PUBLIC_DESKTOP) → trang này không tồn tại.
export default function Page() {
  if (!DESKTOP) notFound();
  return <Suspense><DesktopApp /></Suspense>;
}
