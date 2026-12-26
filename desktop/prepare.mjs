// Gom bản build standalone của Next (DESKTOP_BUILD=1 npm run build) vào desktop/server để đóng gói thành app Windows
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
const root = join(import.meta.dirname, "..");
const out = join(import.meta.dirname, "server");
const sa = join(root, ".next", "standalone");
if (!existsSync(join(sa, "server.js"))) { console.error("Chưa có .next/standalone — chạy: DESKTOP_BUILD=1 npm run build"); process.exit(1); }
rmSync(out, { recursive: true, force: true });
cpSync(sa, out, { recursive: true });
cpSync(join(root, ".next", "static"), join(out, ".next", "static"), { recursive: true });
if (existsSync(join(root, "public"))) cpSync(join(root, "public"), join(out, "public"), { recursive: true });
rmSync(join(out, ".env"), { force: true }); rmSync(join(out, ".env.local"), { force: true }); // không gói file bí mật
console.log("Đã chuẩn bị desktop/server");
