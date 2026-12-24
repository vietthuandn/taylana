// Danh sách các mẫu trang chủ. Thêm mẫu mới: xem docs/HOME_VARIANTS.md
import type { ReactNode } from "react";
import type { HomeVariantProps } from "./homeData";
import HomeV1 from "@/components/home/variants/v1-hien-tai";
import HomeV2 from "@/components/home/variants/v2-co-ban";
import HomeV3 from "@/components/home/variants/v3-ketnoi";
import HomeV4 from "@/components/home/variants/v4-tem-vui";
import HomeV5 from "@/components/home/variants/v5-dashboard";
import HomeV6 from "@/components/home/variants/v6-y2k";

import HomeV7 from "@/components/home/variants/v7-cute-3d";
import HomeV8 from "@/components/home/variants/v8-phang";
import { CUTE_HOME_VARIANT } from "@/components/cute3d/CutePage";

export type HomeVariantMeta = { id: string; name: string; description: string; createdAt: string };
// component: hàm dựng giao diện (server component đồng bộ, không dùng hook)
export type HomeVariant = HomeVariantMeta & { component: (props: HomeVariantProps) => ReactNode };

export const homeVariants: HomeVariant[] = [
  { id: "v1-hien-tai", name: "Mẫu 1 · Hiện tại", description: "Banner + 6 ô vuông màu (trang chủ gốc).", createdAt: "2026-11-01", component: HomeV1 },
  { id: "v2-co-ban", name: "Mẫu 2 · Cơ bản", description: "Dòng chào căn giữa + 6 lựa chọn dạng thẻ ngang.", createdAt: "2026-11-18", component: HomeV2 },
  { id: "v3-ketnoi", name: "Mẫu 3 · Kết Nối", description: "6 mục nối thành 1 hành trình vẽ tay: Hướng dẫn → Thiết kế → Đặt đơn → Gửi file → Đánh giá → Liên hệ.", createdAt: "2026-11-18", component: HomeV3 },
  { id: "v4-tem-vui", name: "Mẫu 4 · Tem Vui", description: "6 sticker tròn chữ uốn cong, mỗi mục 1 con vật / trái cây vẽ tay: Cú, Mèo, Dâu, Ếch, Bơ, Nho.", createdAt: "2026-11-18", component: HomeV4 },
  { id: "v5-dashboard", name: "Mẫu 5 · Bảng Điều Khiển", description: "Trang chủ dạng dashboard: thanh bên, thẻ chào, quy trình, lối tắt và mọi trang của web chia theo nhóm (Đặt hàng · Thiết kế · Gửi file · Khám phá) + 6 ô nổi bật.", createdAt: "2026-11-18", component: HomeV5 },
  { id: "v6-y2k", name: "Mẫu 6 · Y2K", description: "Phong cách Y2K: nền ánh hologram + lưới, chữ chrome, sao lấp lánh, dải chữ chạy, các mục là nút kẹo bóng (không icon). Khi dùng mẫu này, header + các trang xem (Liên hệ, Gallery, Về chúng tôi, Đơn hàng của tôi) cũng đổi sang Y2K.", createdAt: "2026-12-06", component: HomeV6 },
  { id: CUTE_HOME_VARIANT, name: "Mẫu 7 · Kẹo 3D", description: "Menu trang chủ, Thiết kế và Liên hệ với minh họa 3D pastel.", createdAt: "2026-12-10", component: HomeV7 },
  { id: "v8-phang", name: "Mẫu 8 · Phẳng", description: "Cơ bản nhất: màu phẳng, icon phẳng, không bóng đổ, không gradient, không hiệu ứng. Khi dùng mẫu này, header + trang Thiết kế, Liên hệ và các trang khách cũng đổi sang kiểu phẳng.", createdAt: "2026-12-24", component: HomeV8 },
];

export const findHomeVariant = (id?: string | null) => homeVariants.find((v) => v.id === id);
// Chỉ phần thông tin (không có component) — truyền được sang client component
export const homeVariantMeta = (): HomeVariantMeta[] => homeVariants.map(({ id, name, description, createdAt }) => ({ id, name, description, createdAt }));
