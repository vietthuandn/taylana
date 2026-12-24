import Link from "next/link";
import { BookOpen, ClipboardList, Disc3, Facebook, Image as ImageIcon, Info, Mail, MessageCircle, Package, Palette, Phone, ShoppingCart, Upload, type LucideIcon } from "lucide-react";
import type { TileItem } from "@/lib/tileItems";

/* Giao diện "Phẳng" (Mẫu 8): khối màu đặc, icon phẳng, không bóng, không gradient, không hiệu ứng.
   Dùng chung Trang chủ · Thiết kế · Liên hệ. */
const COLORS = ["#ff5fa2", "#3b82f6", "#22c55e", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#64748b"];
const strip = (s: string) => s.replace(/\[|\]/g, "");

// icon theo link / tên mục
function iconOf(it: TileItem): LucideIcon {
  const s = `${it.href} ${it.title}`.toLowerCase();
  if (/huong-dan|hướng dẫn/.test(s)) return BookOpen;
  if (/gui-file|gửi file|upload/.test(s)) return Upload;
  if (/dat-don|gio-hang|đặt|giỏ/.test(s)) return ShoppingCart;
  if (/don-hang|đơn hàng/.test(s)) return ClipboardList;
  if (/thiet-ke|thiết kế|custom|template/.test(s)) return Palette;
  if (/san-pham|sản phẩm/.test(s)) return Package;
  if (/gallery|ảnh/.test(s)) return ImageIcon;
  if (/ve-chung-toi|về chúng tôi/.test(s)) return Info;
  if (/facebook|fb\./.test(s)) return Facebook;
  if (/zalo|messenger|m\.me|chat|tin nhắn/.test(s)) return MessageCircle;
  if (/tel:|điện thoại|hotline|phone/.test(s)) return Phone;
  if (/mailto:|email/.test(s)) return Mail;
  if (/lien-he|liên hệ/.test(s)) return Phone;
  return Disc3;
}

export function FlatTiles({ items, showDesc = false }: { items: TileItem[]; showDesc?: boolean }) {
  const list = items.filter((x) => !x.hidden);
  return (
    <ul className={`grid grid-cols-2 gap-3 ${list.length > 6 ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
      {list.map((it, i) => {
        const Icon = iconOf(it);
        const inner = (
          <>
            <Icon size={32} strokeWidth={2} aria-hidden />
            <span className="text-[16px] font-semibold leading-tight">{strip(it.title)}</span>
            {showDesc && it.desc && <span className="whitespace-pre-line text-[12px] leading-snug opacity-90">{it.desc}</span>}
          </>
        );
        const cls = "flex h-full min-h-[120px] flex-col items-start justify-end gap-2 rounded-[6px] p-4 text-white hover:opacity-90";
        const style = { background: COLORS[i % COLORS.length] };
        const href = it.href;
        return (
          <li key={it.id}>
            {!href ? <div className={cls} style={style}>{inner}</div>
              : /^(https?:|tel:|mailto:)/i.test(href) ? <a href={href} className={cls} style={style} {...(/^https?:/i.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{inner}</a>
              : <Link href={href} scroll={!href.includes("?")} className={cls} style={style}>{inner}</Link>}
          </li>
        );
      })}
    </ul>
  );
}

export function FlatPage({ title, sub, items, showDesc }: { title: string; sub?: string; items: TileItem[]; showDesc?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-[900px] flex-1 px-4 py-8 font-sans">
      <h1 className="font-sans text-[28px] font-bold normal-case tracking-normal text-[#111827]">{title}</h1>
      {sub && <p className="mt-1 text-[15px] text-[#6b7280]">{sub}</p>}
      <div className="mt-6"><FlatTiles items={items} showDesc={showDesc} /></div>
    </div>
  );
}
