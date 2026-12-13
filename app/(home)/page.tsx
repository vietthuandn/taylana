import { getStatusPageCached, isHomeLocked } from "@/lib/statusPagesLoad";
import { StatusView } from "@/components/site/StatusView";
import { DEFAULT_HOME_VARIANT, getActiveHomeVariant, getHomeData } from "@/lib/homeData";
import { findHomeVariant } from "@/lib/homeVariants";

// Trang chủ: mẫu chính thức (Admin → Giao diện). Trang tĩnh, làm mới tối đa mỗi 60 giây (admin lưu thì cập nhật ngay)
// — không kiểm tra đăng nhập, không đọc tham số → mở rất nhanh. Xem trước mẫu khác: /xem-truoc/<id> (chỉ admin).
export const revalidate = 60;
export const metadata = { title: { absolute: "Taylana Printing Service" } };

export default async function HomePage() {
  // "Khoá trang chủ": trang đơn giản như 404, không nút điều hướng (khách chỉ vào được các trang tiệm gửi link)
  if (await isHomeLocked()) {
    const nf = await getStatusPageCached("notfound");
    // phủ kín màn hình, che luôn header (không còn menu / nút điều hướng)
    return <div className="fixed inset-0 z-[100] flex overflow-auto"><StatusView full page={{ ...nf, message: "Trang này không tồn tại.\nLiên hệ admin nếu muốn vào.", buttons: [] }} /></div>;
  }
  let variant = findHomeVariant(await getActiveHomeVariant()) ?? findHomeVariant(DEFAULT_HOME_VARIANT)!;
  // Mẫu bị lỗi khi dựng → tự dùng "v1-hien-tai"
  try {
    return variant.component(await getHomeData(variant.id));
  } catch {
    variant = findHomeVariant(DEFAULT_HOME_VARIANT)!;
    return variant.component(await getHomeData(variant.id));
  }
}
