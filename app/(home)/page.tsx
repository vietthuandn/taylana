import { getStatusPageCached, isHomeLocked } from "@/lib/statusPagesLoad";
import { StatusView } from "@/components/site/StatusView";
import { HomeLock } from "@/components/site/HomeLock";
import { DEFAULT_HOME_VARIANT, getActiveHomeVariant, getHomeData } from "@/lib/homeData";
import { findHomeVariant } from "@/lib/homeVariants";

// Trang chủ: mẫu chính thức (Admin → Giao diện). Trang tĩnh, làm mới tối đa mỗi 60 giây (admin lưu thì cập nhật ngay)
// — không kiểm tra đăng nhập, không đọc tham số → mở rất nhanh. Xem trước mẫu khác: /xem-truoc/<id> (chỉ admin).
export const revalidate = 60;
export const metadata = { title: { absolute: "Taylana Printing Service" } };

export default async function HomePage() {
  // "Khoá trang chủ": khách thấy trang đơn giản như 404 phủ kín màn hình (không nút điều hướng) — admin đã đăng nhập thì lớp phủ tự bỏ
  const locked = await isHomeLocked();
  const lock = locked ? <HomeLock><StatusView full page={{ ...(await getStatusPageCached("notfound")), message: "Trang này không tồn tại.\nLiên hệ admin nếu muốn vào.", buttons: [] }} /></HomeLock> : null;
  let variant = findHomeVariant(await getActiveHomeVariant()) ?? findHomeVariant(DEFAULT_HOME_VARIANT)!;
  // Mẫu bị lỗi khi dựng → tự dùng "v1-hien-tai"
  try {
    return <>{variant.component(await getHomeData(variant.id))}{lock}</>;
  } catch {
    variant = findHomeVariant(DEFAULT_HOME_VARIANT)!;
    return <>{variant.component(await getHomeData(variant.id))}{lock}</>;
  }
}
