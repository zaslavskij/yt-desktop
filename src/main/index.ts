import { app, BrowserWindow } from "electron";
import path from "path";
import { registerIpc } from "./ipc";
import { initNotifications } from "./notifications";
import { loadSettings, getSettings } from "./settings";
import { initWorker, flushJobs } from "./downloader/worker";
import { createFileJobStorage } from "./downloader/jobStorage";

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 600,
    title: "YT Desktop",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // electron-vite: dev → HMR URL, prod → файл
  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  loadSettings();
  // Воркер скачивает в папку из настроек (единственный источник правды — main);
  // история задач персистится в userData/jobs.json (см. jobStorage.ts)
  initWorker({
    downloadsDir: () => getSettings().downloadsDir,
    // Язык строк доменного слоя (ошибки yt-dlp и т. п.) — из настроек
    language: () => getSettings().language,
    // Cookies из браузера для yt-dlp (--cookies-from-browser) — из настроек
    cookiesFromBrowser: () => getSettings().cookiesFromBrowser,
    // Файл cookies.txt для yt-dlp (--cookies) — из настроек (приоритетнее браузера)
    cookiesFile: () => getSettings().cookiesFile,
    storage: createFileJobStorage(
      path.join(app.getPath("userData"), "jobs.json"),
    ),
  });
  registerIpc();
  initNotifications(() => getSettings().language);
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  // Дописываем отложенные прогресс-обновления истории задач
  flushJobs();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
