import Link from "next/link";
import { y2kFont } from "@/components/y2k/font";
import { Y2KTiles } from "@/components/y2k/Y2KTiles";
import type { HomeVariantProps } from "@/lib/homeData";

// Mẫu 6 · Y2K — nền ánh hologram + lưới, chữ chrome, sao lấp lánh, dải chữ chạy, các mục là nút "kẹo" bóng (KHÔNG icon).
// Dữ liệu chung: Admin → Trang chủ (banner: tiêu đề, mô tả, 2 nút · 6 mục). Dữ liệu riêng (variant_settings["v6-y2k"]):
//   { marquee?: string }  — chữ chạy trên đầu trang
// sao 4 cánh lấp lánh (trang trí nền)
const STARS = [
  { l: "6%", t: "14%", s: 34, d: "0s" }, { l: "88%", t: "10%", s: 26, d: ".8s" }, { l: "78%", t: "62%", s: 40, d: "1.6s" },
  { l: "12%", t: "70%", s: 22, d: "2.2s" }, { l: "50%", t: "6%", s: 18, d: "1.1s" }, { l: "94%", t: "86%", s: 20, d: ".4s" }, { l: "3%", t: "42%", s: 16, d: "1.9s" },
];
const Star = ({ s }: { s: number }) => (
  <svg width={s} height={s} viewBox="0 0 40 40" aria-hidden><path d="M20 0C21 13 27 19 40 20 27 21 21 27 20 40 19 27 13 21 0 20 13 19 19 13 20 0Z" fill="url(#y2k-star)" /></svg>
);

export default function HomeY2K({ home, items, settings }: HomeVariantProps) {
  // tiêu đề: bỏ "Chào mừng đến…" — chỉ giữ tên tiệm (đổi được: variant_settings["v6-y2k"].title)
  const title = (settings.title as string) || "Tiệm In Taylana";
  const sub = home.banner_subtitle || "Thiết kế & in CD theo yêu cầu";
  const marquee = (settings.marquee as string) || "★ TIỆM IN TAYLANA ★ CD · BOOKLET · PHOTOCARD ★ THIẾT KẾ THEO YÊU CẦU ★ IN ĐẸP · GIAO NHANH";
  const list = items.filter((i) => !i.hidden);
  return (
    <div className={`y2k-home relative flex flex-1 flex-col overflow-hidden ${y2kFont.className}`}>
      <style>{CSS}</style>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs><linearGradient id="y2k-star" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#d9f3ff" /><stop offset="1" stopColor="#ffc6ec" /></linearGradient></defs>
      </svg>
      {STARS.map((x, i) => <span key={i} className="y2k-star pointer-events-none absolute" style={{ left: x.l, top: x.t, animationDelay: x.d }}><Star s={x.s} /></span>)}

      {/* dải chữ chạy */}
      <div className="y2k-marquee relative z-10 overflow-hidden whitespace-nowrap py-1.5 text-[13px] font-bold tracking-[0.14em]">
        <span className="y2k-marquee-in inline-block">{`${marquee}   ${marquee}   ${marquee}   `}</span>
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-[980px] flex-1 flex-col items-center justify-center gap-7 px-4 py-10">
        {/* tiêu đề chrome */}
        <div className="text-center">
          <p className="y2k-chip mx-auto mb-3 inline-block rounded-full px-4 py-1 text-[12px] font-bold uppercase tracking-[0.2em]">Welcome to</p>
          <h1 className="y2k-chrome text-[44px] font-bold uppercase leading-[1.02] sm:text-[68px]">{title}</h1>
          <p className="mx-auto mt-3 max-w-[560px] text-[16px] font-semibold text-[#5b4b8a] sm:text-[18px]">{sub}</p>
        </div>


        {/* các mục: cửa sổ kiểu Y2K, bên trong là thẻ kẹo bóng viền chrome — chỉ chữ, không icon */}
        {list.length > 0 && (
          <div className="y2k-window w-full max-w-[820px]">
            <div className="y2k-titlebar flex items-center justify-between px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.16em] text-white">
              <span>taylana.exe</span><span aria-hidden>— ▢ ✕</span>
            </div>
            <div className="p-4 sm:p-6"><Y2KTiles items={list} showDesc /></div>
          </div>
        )}
        {home.banner_note && <p className="text-center text-[13px] font-semibold text-[#7a6aa8]">{home.banner_note}</p>}
      </div>
    </div>
  );
}

const CSS = `
.y2k-home{background:
  radial-gradient(120% 80% at 10% 0%, #ffd6f2 0%, transparent 55%),
  radial-gradient(90% 70% at 100% 20%, #c9ecff 0%, transparent 55%),
  radial-gradient(80% 70% at 50% 110%, #e2d4ff 0%, transparent 60%),
  linear-gradient(135deg,#fdf2ff,#eef8ff 45%,#f6efff);
}
.y2k-home::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.5;
  background-image:linear-gradient(rgba(150,120,255,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(150,120,255,.18) 1px,transparent 1px);
  background-size:36px 36px;mask-image:linear-gradient(to bottom,transparent,#000 30%,#000 70%,transparent)}
.y2k-star{animation:y2kTwinkle 2.6s ease-in-out infinite;filter:drop-shadow(0 0 6px rgba(255,255,255,.9)) drop-shadow(0 0 10px rgba(255,150,220,.6))}
@keyframes y2kTwinkle{0%,100%{transform:scale(.7) rotate(0);opacity:.55}50%{transform:scale(1.1) rotate(20deg);opacity:1}}
.y2k-marquee{color:#fff;background:linear-gradient(90deg,#ff5fb8,#9b6bff,#3fb6ff,#ff5fb8);background-size:200% 100%;animation:y2kShift 8s linear infinite;text-shadow:0 1px 0 rgba(0,0,0,.18)}
.y2k-marquee-in{animation:y2kMarquee 28s linear infinite}
@keyframes y2kMarquee{from{transform:translateX(0)}to{transform:translateX(-33.33%)}}
@keyframes y2kShift{from{background-position:0 0}to{background-position:200% 0}}
.y2k-chip{color:#7c3aed;background:linear-gradient(180deg,#fff,#efe6ff);border:1.5px solid #c4b1ff;box-shadow:inset 0 1px 0 #fff,0 2px 0 #c4b1ff}
@media (prefers-reduced-motion:reduce){.y2k-star,.y2k-marquee,.y2k-marquee-in{animation:none}}
`;
