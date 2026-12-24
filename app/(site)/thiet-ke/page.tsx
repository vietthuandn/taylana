import { CutePage, CUTE_HOME_VARIANT } from "@/components/cute3d/CutePage";
import { Suspense } from "react";
import { ToolGrid } from "@/components/site/ToolGrid";
import { TileGrid } from "@/components/site/TileGrid";
import { getActiveHomeVariant, getDesignPage } from "@/lib/homeData";
import { Y2KPage } from "@/components/y2k/Y2KTiles";
import { FlatPage } from "@/components/flat/FlatTiles";
import { getCanvaData } from "@/lib/canvaLoad";
import { CanvaModal } from "./CanvaModal";

export const metadata = { title: "Thiết Kế" };
export const revalidate = 60;

// Tạm ẩn các công cụ này khỏi danh sách, kể cả mục đã lưu trong cài đặt.
const pausedPaths = new Set(["/thiet-ke/cd", "/thiet-ke/back-template", "/thiet-ke/front-template"]);
const pausedTitles = new Set(["thiết kế cd", "bìa sau", "bìa trước", "back cover template", "front cover template"]);

// Trang chọn công cụ thiết kế — mục & mẫu giao diện chỉnh ở Admin → Giao diện → Thiết kế
// (Mẫu 1: lưới "ảnh + tên" giống trang chủ Mẫu 1 · Mẫu 2: thẻ có mô tả). Thẻ Canva mở modal ngay trên trang (?canva=1).
export default async function DesignToolsPage() {
  const [canva, page, variant] = await Promise.all([getCanvaData(), getDesignPage(), getActiveHomeVariant().catch(() => "")]);
  const items = page.items.filter(({ href, title }) => {
    const path = href.split(/[?#]/, 1)[0].replace(/\/+$/, "");
    return !pausedPaths.has(path) && !pausedTitles.has(title.trim().normalize("NFC").toLocaleLowerCase("vi"));
  });
  return (
    <>
      {variant === CUTE_HOME_VARIANT ? <CutePage label="Thiết Kế" items={items} />
        : variant === "v8-phang" ? <FlatPage title="Thiết kế" items={items} showDesc /> // skin Phẳng (trang chủ Mẫu 8)
        : variant === "v6-y2k" ? <Y2KPage title="Thiết Kế" items={items} showDesc win="design.exe" /> // skin Y2K (trang chủ Mẫu 6)
        : page.theme === "1"
        ? <div className="mx-auto flex w-full max-w-6xl flex-col px-4 py-4 md:py-6"><section className="flex justify-center pt-2 md:pt-4"><TileGrid items={items} /></section></div>
        : <div className="mx-auto w-full max-w-[1200px] px-4 py-6 lg:px-6"><ToolGrid tools={items.filter((t) => !t.hidden).map((t) => ({ href: t.href, title: t.title, label: "", desc: t.desc ?? "", kind: t.id, image: t.image_url ?? undefined }))} /></div>}
      <Suspense><CanvaModal templates={canva.templates} button={canva.button} /></Suspense>
    </>
  );
}
