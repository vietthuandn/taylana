import Image from "next/image";
import { CutePage } from "@/components/cute3d/CutePage";
import styles from "@/components/cute3d/cute.module.css";
import type { HomeVariantProps } from "@/lib/homeData";

export default function HomeCute3D({ home, items }: HomeVariantProps) {
  const hero = home.banner_enabled && home.banner_image_enabled
    ? <Image src="/cute-3d/disc.webp" alt="" width={320} height={320} unoptimized className={styles.heroArt} />
    : undefined;

  return (
    <CutePage title={home.banner_enabled ? home.banner_title || "Tiệm In Taylana" : "Tiệm In Taylana"}
      intro={home.banner_enabled ? home.banner_subtitle : undefined} items={items} hero={hero} />
  );
}
