import { pageBgStyle, themeCss } from "@/lib/theme";
import { getTheme } from "@/lib/themeLoad";
import { ThemeProvider } from "./ThemeContext";
import { getActiveHomeVariant } from "@/lib/homeData";

// Khung trang khách có Theme: biến màu (ghi đè :root) + nền trang (màu / ảnh)
export async function ThemeShell({ className, children }: { className: string; children: React.ReactNode }) {
  const [t, variant] = await Promise.all([getTheme(), getActiveHomeVariant().catch(() => "")]);
  const css = themeCss(t);
  // mẫu trang chủ Y2K đang dùng → header + các trang xem cũng theo Y2K (globals.css: [data-skin="y2k"])
  return (
    <div className={className} style={pageBgStyle(t)} data-skin={variant === "v6-y2k" ? "y2k" : variant === "v8-phang" ? "flat" : undefined}>
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <ThemeProvider value={t}>{children}</ThemeProvider>
    </div>
  );
}
