/* Taylana — app Windows cho Bàn in. MỌI THỨ CHẠY TRÊN MÁY:
   · server Next (bản standalone trong resources/server, build với NEXT_PUBLIC_DESKTOP=1) chạy ở 127.0.0.1:39017, mở /desktop
   · dữ liệu (phiên, đơn, gói, quy tắc) + ảnh lưu trong bộ nhớ của app (IndexedDB, thư mục %APPDATA%/Taylana) — không Supabase, không Vercel
   · chỉ ra Internet khi tải ảnh từ link Google Drive
   · in: trang gửi các tờ (ảnh JPEG đúng khổ) → cửa sổ ẩn → máy in, khổ giấy đúng kích thước, không lề, 100%
   Cổng CỐ ĐỊNH: đổi cổng = đổi "địa chỉ" → không thấy dữ liệu cũ. Đừng đổi PORT. */
const { app, BrowserWindow, ipcMain, session, shell, dialog } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

app.setName("Taylana");
// tắt tăng tốc phần cứng: tránh lỗi cửa sổ đen trên một số máy / card đồ hoạ (Bàn in chỉ vẽ canvas 2D, không cần GPU)
app.disableHardwareAcceleration();
const PORT = 39017;
const HOST = "127.0.0.1";
const ORIGIN = `http://${HOST}:${PORT}`;
let server = null;
let win = null;

const serverDir = () => (app.isPackaged ? path.join(process.resourcesPath, "server") : path.join(__dirname, "server"));
function alive() {
  return new Promise((res) => {
    const r = http.get({ host: HOST, port: PORT, path: "/desktop", timeout: 1500 }, (x) => { x.resume(); res(true); });
    r.on("error", () => res(false));
    r.on("timeout", () => { r.destroy(); res(false); });
  });
}
// nhật ký bộ chạy nền: %APPDATA%/Taylana/server.log (gửi file này khi báo lỗi)
const logFile = () => path.join(app.getPath("userData"), "server.log");
const tail = () => { try { return fs.readFileSync(logFile(), "utf8").split(/\r?\n/).filter(Boolean).slice(-8).join("\n"); } catch { return ""; } };
async function startServer() {
  if (await alive()) return;
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  const log = fs.openSync(logFile(), "w");
  let exited = null;
  server = spawn(process.execPath, [path.join(serverDir(), "server.js")], {
    cwd: serverDir(),
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", NODE_PATH: path.join(serverDir(), "deps"), PORT: String(PORT), HOSTNAME: HOST, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", log, log], windowsHide: true,
  });
  server.on("error", (e) => { exited = String(e.message || e); });
  server.on("exit", (code) => { server = null; exited = exited || `mã ${code}`; if (code && win) dialog.showErrorBox("Taylana", `Bộ chạy nền dừng (${exited}).\n\n${tail()}`); });
  for (let i = 0; i < 120 && !exited; i++) { if (await alive()) return; await new Promise((r) => setTimeout(r, 500)); }
  throw new Error(`Không khởi động được Taylana${exited ? ` (${exited})` : " sau 60 giây"}.\n\n${tail()}\n\nNhật ký: ${logFile()}`);
}

// màn hình chờ / báo lỗi (hiện ngay khi mở app, không phải chờ server)
const screen = (title, body, retry) => "data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#fff;font:14px system-ui,sans-serif">
  <div style="text-align:center;max-width:640px;padding:24px"><div style="width:56px;height:56px;margin:0 auto 16px;border-radius:14px;background:#ff5fa2;display:grid;place-items:center;font:700 30px system-ui">T</div>
  <div style="font-size:18px;font-weight:700;margin-bottom:8px">${title}</div><div style="color:#a1a1aa;white-space:pre-wrap;text-align:left">${body}</div>
  ${retry ? `<p><a href="${ORIGIN}/desktop" style="display:inline-block;margin-top:16px;padding:9px 18px;border-radius:8px;background:#ff5fa2;color:#fff;text-decoration:none;font-weight:600">Thử lại</a></p>` : ""}</div></body>`);
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const appLog = (line) => { try { fs.appendFileSync(path.join(app.getPath("userData"), "app.log"), `[${new Date().toISOString()}] ${line}\n`); } catch { /* bỏ qua */ } };

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 680, title: "Taylana", autoHideMenuBar: true, backgroundColor: "#0a0a0a",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: false, plugins: true },
  });
  win.loadURL(screen("Đang mở Taylana…", "Lần đầu mở có thể mất vài giây."));
  const wc = win.webContents;
  // trang không tải được → báo lỗi rõ ràng (thay vì màn hình đen) + ghi app.log
  wc.on("did-fail-load", (_e, code, desc, url, main) => { if (!main || code === -3 || url.startsWith("data:")) return; appLog(`không tải được ${url}: ${code} ${desc}`); wc.loadURL(screen("Không mở được trang Bàn in", esc(`${desc} (${code})\n\n${tail()}\n\nNhật ký: ${app.getPath("userData")}`), true)); });
  wc.on("render-process-gone", (_e, d) => { appLog(`trang bị dừng: ${d.reason}`); if (d.reason !== "clean-exit") wc.loadURL(screen("Trang bị dừng đột ngột", esc(`Lý do: ${d.reason}`), true)); });
  wc.on("console-message", (_e, level, msg) => { if (level >= 3) appLog(`lỗi trang: ${msg}`); });
  // F5 / Ctrl+R: tải lại · F12: công cụ kiểm tra lỗi
  wc.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown") return;
    if (i.key === "F5" || (i.control && i.key.toLowerCase() === "r")) { wc.reload(); e.preventDefault(); }
    if (i.key === "F12") { wc.toggleDevTools(); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    // PDF (blob:) và trang trong app → cửa sổ con trong app; link ngoài → trình duyệt mặc định
    if (url.startsWith(ORIGIN) || url.startsWith("blob:") || url === "about:blank") return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { plugins: true } } };
    shell.openExternal(url);
    return { action: "deny" };
  });
  win.on("page-title-updated", (e) => e.preventDefault());
  win.on("closed", () => { win = null; });
}

// Google Drive: cho phép trang trong app đọc ảnh trực tiếp (thêm CORS cho googleapis / googleusercontent)
function allowDrive() {
  session.defaultSession.webRequest.onHeadersReceived({ urls: ["https://*.googleapis.com/*", "https://*.googleusercontent.com/*"] }, (d, cb) => {
    const h = { ...d.responseHeaders };
    for (const k of Object.keys(h)) if (k.toLowerCase().startsWith("access-control-allow-")) delete h[k];
    h["Access-Control-Allow-Origin"] = [ORIGIN];
    h["Access-Control-Allow-Headers"] = ["*"];
    cb({ responseHeaders: h });
  });
}

// ---------- in ----------
ipcMain.on("taylana:version", (e) => { e.returnValue = app.getVersion(); });
ipcMain.handle("taylana:printers", async () => {
  const list = await (win ?? BrowserWindow.getAllWindows()[0]).webContents.getPrintersAsync();
  return list.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }));
});
ipcMain.handle("taylana:print", async (_e, job) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "taylana-in-"));
  try {
    const W = Number(job.widthMm), H = Number(job.heightMm);
    const imgs = job.pages.map((buf, i) => { const f = `to-${i + 1}.jpg`; fs.writeFileSync(path.join(dir, f), Buffer.from(buf)); return f; });
    // mỗi tờ = 1 trang đúng khổ W × H mm, ảnh phủ kín trang, không lề
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      @page { size: ${W}mm ${H}mm; margin: 0; }
      html, body { margin: 0; padding: 0; background: #fff; }
      .p { width: ${W}mm; height: ${H}mm; page-break-after: always; break-after: page; overflow: hidden; }
      .p:last-child { page-break-after: auto; break-after: auto; }
      img { display: block; width: ${W}mm; height: ${H}mm; }
    </style></head><body>${imgs.map((f) => `<div class="p"><img src="${f}"></div>`).join("")}</body></html>`;
    const file = path.join(dir, "in.html");
    fs.writeFileSync(file, html);
    const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    await pw.loadFile(file);
    const opts = {
      silent: !job.dialog, deviceName: job.printer || undefined, printBackground: true, color: !!job.color,
      copies: Math.max(1, Number(job.copies) || 1), landscape: false, scaleFactor: 100,
      margins: { marginType: "none" }, pageSize: { width: Math.round(W * 1000), height: Math.round(H * 1000) }, // micromet
    };
    const res = await new Promise((resolve) => pw.webContents.print(opts, (ok, reason) => resolve({ ok, error: ok ? undefined : reason })));
    pw.destroy();
    return res;
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    setTimeout(() => fs.rmSync(dir, { recursive: true, force: true }), 60_000);
  }
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    allowDrive();
    createWindow(); // hiện màn hình chờ ngay
    try { await startServer(); win?.loadURL(`${ORIGIN}/desktop`); }
    catch (e) { appLog(String((e && e.message) || e)); win?.loadURL(screen("Không khởi động được Taylana", esc(String((e && e.message) || e)), true)); }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => { if (server) server.kill(); });
}
