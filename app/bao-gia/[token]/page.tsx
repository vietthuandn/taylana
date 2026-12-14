import { SupplierForm } from "./SupplierForm";

// Trang nhà cung cấp báo giá — nằm ngoài nhóm (site): không header, không menu, không link sang trang khác.
export const metadata = { title: "Báo giá", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SupplierForm token={token} />;
}
