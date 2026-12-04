import Link from "next/link";
import { AdminPage, PageHeader } from "@/components/admin/ui";
import { BookletImposer } from "@/components/admin/tools/BookletImposer";
import { ScanSplitter } from "@/components/admin/tools/ScanSplitter";

// Công cụ → Dàn trang booklet: tab Dàn trang in (gáy giữa) · Tách trang scan (ảnh scan 2 trang → từng trang lẻ)
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const scan = (await searchParams).tab === "scan";
  const tab = (on: boolean) => `-mb-px shrink-0 border-b-2 px-3 py-2 text-[14px] font-medium ${on ? "border-[#ff5fa2] text-[#ff5fa2]" : "border-transparent text-[#52525b] hover:text-[#18181b]"}`;
  return (
    <AdminPage>
      <PageHeader title="Dàn trang booklet" />
      <nav className="mb-5 flex gap-1 border-b border-[#e5e5e7]">
        <Link href="/admin/cong-cu/dan-trang" className={tab(!scan)}>Dàn trang in</Link>
        <Link href="/admin/cong-cu/dan-trang?tab=scan" className={tab(scan)}>Tách trang scan</Link>
      </nav>
      {scan ? <ScanSplitter /> : <BookletImposer />}
    </AdminPage>
  );
}
