import { CutePage, CUTE_HOME_VARIANT } from "@/components/cute3d/CutePage";
import { PageHeader } from "@/components/ui/PageHeader";
import { TileGrid } from "@/components/site/TileGrid";
import { getActiveHomeVariant, getContactItems } from "@/lib/homeData";
import { Y2KPage } from "@/components/y2k/Y2KTiles";
import { FlatPage } from "@/components/flat/FlatTiles";

export const metadata = { title: "Liên hệ" };
export const revalidate = 60;

// Liên hệ: lưới ảnh + tên giống Trang chủ / Thiết kế (Admin → Giao diện → Liên hệ). Mục không có link = chỉ hiện thông tin (vd. Giờ làm việc).
export default async function ContactPage() {
  const [items, variant] = await Promise.all([getContactItems(), getActiveHomeVariant().catch(() => "")]);
  if (variant === CUTE_HOME_VARIANT) return <CutePage label="Liên hệ" items={items} />;
  if (variant === "v8-phang") return <FlatPage title="Liên hệ" items={items} showDesc />; // skin Phẳng (trang chủ Mẫu 8)
  if (variant === "v6-y2k") return <Y2KPage title="Liên Hệ" items={items} showDesc win="contact.exe" />; // skin Y2K (trang chủ Mẫu 6)
  return (
    <>
      <PageHeader title="Liên hệ" />
      <div className="mx-auto flex w-full max-w-6xl flex-col px-4 pb-6">
        <section className="flex justify-center pt-2 md:pt-4"><TileGrid items={items} showDesc /></section>
      </div>
    </>
  );
}
