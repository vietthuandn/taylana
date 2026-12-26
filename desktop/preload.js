/* Cầu nối an toàn giữa trang Bàn in và Electron: chỉ 2 việc — liệt kê máy in, in các tờ đã dựng sẵn. */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("taylana", {
  version: ipcRenderer.sendSync("taylana:version"),
  printers: () => ipcRenderer.invoke("taylana:printers"),
  print: (job) => ipcRenderer.invoke("taylana:print", job),
});
