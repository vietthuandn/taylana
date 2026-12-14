import { getStatusPageCached, isHomeLocked } from "@/lib/statusPagesLoad";
import { StatusView } from "@/components/site/StatusView";
import { HomeLock } from "@/components/site/HomeLock";

// "Khoá trang chủ" bật → mọi trang khách (trang chủ + các trang trong (site)) bị phủ trang đơn giản như 404, chỉ có nút Đăng nhập.
// Admin đã đăng nhập thì lớp phủ tự bỏ. Trang báo giá nhà cung cấp (/bao-gia/<mã>) nằm ngoài nên không bị phủ.
export async function SiteLock() {
  if (!(await isHomeLocked())) return null;
  const page = { ...(await getStatusPageCached("notfound")), message: "Trang này không tồn tại.\nLiên hệ admin nếu muốn vào.", buttons: [] };
  return <HomeLock><StatusView full page={page} /></HomeLock>;
}
