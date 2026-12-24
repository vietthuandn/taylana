import type { HomeVariantProps } from "@/lib/homeData";
import { FlatPage } from "@/components/flat/FlatTiles";

// Mẫu 8 · Phẳng — cơ bản nhất: tên tiệm, 1 dòng mô tả, các mục là khối màu đặc + icon phẳng.
// Dữ liệu chung: Admin → Trang chủ (banner + các mục). Dữ liệu riêng (variant_settings["v8-phang"]): { title?: string }
export default function HomeFlat({ home, items, settings }: HomeVariantProps) {
  return <FlatPage title={(settings.title as string) || "Tiệm In Taylana"} sub={home.banner_subtitle || "Thiết kế & in CD theo yêu cầu."} items={items} showDesc />;
}
