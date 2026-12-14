import { requireAdmin } from "@/lib/admin";
import { redirect } from "next/navigation";
import { AdminPage, PageHeader } from "@/components/admin/ui";
import { BaoGia } from "./BaoGia";

export const metadata = { title: "Báo giá nhà cung cấp" };
// Chỉ admin: đọc / ghi thẳng Supabase từ trình duyệt (RLS chỉ admin)
export default async function Page() {
  const { isAdmin } = await requireAdmin();
  if (!isAdmin) redirect("/admin?khong-quyen=1");
  return <AdminPage wide><PageHeader title="Báo giá nhà cung cấp" /><BaoGia /></AdminPage>;
}
