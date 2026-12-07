import Link from "next/link";
import type { TileItem } from "@/lib/tileItems";
import { y2kFont } from "./font";

/* Skin Y2K — các mục (Trang chủ · Thiết kế · Liên hệ): thẻ "kẹo bóng" viền chrome bạc, ánh bóng trên đầu, chấm bi mờ,
   sao lấp lánh ở góc, lướt sáng khi rê chuột. CHỈ chữ (không icon). CSS: globals.css (.y2k-tile…). */
const CANDY = [["#ff8fd0", "#ff3fa4"], ["#9fdcff", "#3a9dff"], ["#cdb0ff", "#8a5cff"], ["#a9f2cc", "#22c97e"], ["#ffe78f", "#ffaa1f"], ["#ffb8ad", "#ff6352"], ["#b7f5f0", "#1fbfb2"], ["#ffc4e9", "#e05bd0"]];
const strip = (s: string) => s.replace(/\[|\]/g, "");

export function Y2KTiles({ items, showDesc = false }: { items: TileItem[]; showDesc?: boolean }) {
  const list = items.filter((x) => !x.hidden);
  return (
    <ul className={`y2k-tiles grid grid-cols-2 gap-4 sm:gap-5 ${list.length > 6 ? "md:grid-cols-4" : "md:grid-cols-3"} ${y2kFont.className}`}>
      {list.map((it, i) => {
        const [a, b] = CANDY[i % CANDY.length];
        const inner = (
          <span className="y2k-tile-in">
            <span aria-hidden className="y2k-tile-spark">✦</span>
            <span className="y2k-tile-title">{strip(it.title)}</span>
            {showDesc && it.desc && <span className="y2k-tile-desc">{it.desc}</span>}
          </span>
        );
        const style = { ["--a" as string]: a, ["--b" as string]: b, animationDelay: `${i * 70}ms` };
        const href = it.href;
        return (
          <li key={it.id}>
            {!href ? <div className="y2k-tile" style={style}>{inner}</div>
              : /^(https?:|tel:|mailto:)/i.test(href) ? <a href={href} className="y2k-tile" style={style} {...(/^https?:/i.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{inner}</a>
              : <Link href={href} scroll={!href.includes("?")} className="y2k-tile" style={style}>{inner}</Link>}
          </li>
        );
      })}
    </ul>
  );
}

/** khung trang Y2K: tiêu đề chrome + cửa sổ "taylana.exe" chứa các mục */
export function Y2KPage({ title, items, showDesc, win = "taylana.exe" }: { title: string; items: TileItem[]; showDesc?: boolean; win?: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[980px] flex-1 flex-col items-center gap-6 px-4 py-8">
      <h1 className={`y2k-chrome text-center text-[40px] font-bold uppercase leading-none sm:text-[56px] ${y2kFont.className}`}>{title}</h1>
      <div className="y2k-window w-full">
        <div className={`y2k-titlebar flex items-center justify-between px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.16em] text-white ${y2kFont.className}`}>
          <span>{win}</span><span aria-hidden>— ▢ ✕</span>
        </div>
        <div className="p-4 sm:p-6"><Y2KTiles items={items} showDesc={showDesc} /></div>
      </div>
    </div>
  );
}
