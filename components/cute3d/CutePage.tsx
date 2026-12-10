import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import type { TileItem } from "@/lib/tileItems";
import styles from "./cute.module.css";

export const CUTE_HOME_VARIANT = "v7-cute-3d";

const illustrations = {
  "/huong-dan": "guide",
  "/thiet-ke": "design",
  "/tu-thiet-ke": "design",
  "/dat-don": "basket",
  "/gui-file": "upload",
  "/gui-file/cd": "upload",
  "/san-pham": "star",
  "/ve-chung-toi": "star",
  "/lien-he": "contact",
  "/thiet-ke/cd": "disc",
  "/thiet-ke/cd-template": "disc",
  "/thiet-ke/back-template": "camera",
  "/thiet-ke/booklet": "guide",
  "/thiet-ke/booklet-lyrics": "lyrics",
  "/thiet-ke?canva=1": "templates",
  "/thiet-ke/mockup": "mockup",
  zalo: "chat",
  shopee: "basket",
  phone: "phone",
  instagram: "camera",
  threads: "contact",
  hours: "clock",
  email: "mail",
  address: "pin",
} as const;

function tileImage(item: TileItem) {
  const byKey = (key: string) => Object.hasOwn(illustrations, key)
    ? illustrations[key as keyof typeof illustrations]
    : undefined;
  const illustration = byKey(item.href) ?? byKey(item.id);
  return illustration ? `/cute-3d/${illustration}.webp` : item.image_url ?? "/cute-3d/star.webp";
}

function TileLink({ href, children }: { href: string; children: ReactNode }) {
  if (!href) return <div className={styles.tile}>{children}</div>;
  if (/^(https?:|tel:|mailto:)/i.test(href)) {
    const external = /^https?:/i.test(href);
    return <a className={styles.tile} href={href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>{children}</a>;
  }
  return <Link className={styles.tile} href={href} scroll={!href.includes("?")}>{children}</Link>;
}

export function CutePage({ title, intro, items, hero }: {
  title: string;
  intro?: string;
  items: TileItem[];
  hero?: ReactNode;
}) {
  return (
    <section className={`site-ui ${styles.page}`}>
      <div className={styles.content}>
        <div className={hero ? styles.hero : styles.heading}>
          <div>
            <h1 className={styles.title}>{title}</h1>
            {intro && <p className={styles.intro}>{intro}</p>}
          </div>
          {hero}
        </div>
        <ul className={styles.grid}>
          {items.filter((item) => !item.hidden).map((item) => {
            const image = tileImage(item);
            return (
              <li key={item.id}>
                <TileLink href={item.href}>
                  <span className={styles.art}>
                    <Image src={image} alt="" width={320} height={320} unoptimized
                      className={styles.image} />
                  </span>
                  <span className={styles.copy}>
                    <span className={styles.label}>{item.title}</span>
                    {item.desc && <span className={styles.description}>{item.desc}</span>}
                  </span>
                  {item.href && <ArrowUpRight aria-hidden="true" className={styles.arrow} size={17} />}
                </TileLink>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
