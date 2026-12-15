/**
 * IPC-слой (delivery): типизированные обработчики на базе IpcChannels,
 * трансляция событий задач в окна. Валидация входных данных — zod.
 */
import { app, ipcMain, dialog, shell, BrowserWindow } from "electron";
import { z } from "zod";
import {
  createJob,
  createJobs,
  listJobs,
  cancelJob,
  deleteJob,
  probeMedia,
} from "./downloader/worker";
import { jobEvents } from "./downloader/events";
import { cookiesAccessStatus } from "./downloader/browserAccess";
import { getSettings, updateSettings } from "./settings";
import { messages } from "../shared/i18n";
import type { Language } from "../shared/types";
import {
  IpcError,
  createJobSchema,
  createJobsSchema,
  probeSchema,
  cookiesCheckSchema,
  settingsPatchSchema,
} from "../shared/types";
import type { IpcChannels, IpcEvents } from "../shared/types";

/**
 * Обёртка ipcMain.handle: типизированный вход/выход + человекочитаемые ошибки.
 * Кастомные поля Error не переживают сериализацию через ipc, поэтому код
 * ошибки уходит в renderer префиксом сообщения («code: message») —
 * см. IpcError и parseIpcErrorMessage в shared/types.ts.
 */
function safeHandle<C extends keyof IpcChannels>(
  channel: C,
  handler: (
    event: Electron.IpcMainInvokeEvent,
    input: IpcChannels[C]["input"],
  ) => IpcChannels[C]["output"] | Promise<IpcChannels[C]["output"]>,
): void {
  ipcMain.handle(channel, async (event, data) => {
    try {
      return await handler(event, data as IpcChannels[C]["input"]);
    } catch (e) {
      if (e instanceof IpcError) throw new Error(`${e.code}: ${e.message}`);
      if (e instanceof z.ZodError) {
        // Сообщения zod — стабильные ключи («invalid_url», …), переводим
        // их по текущему языку; неизвестные ключи уходят как есть.
        const m = messages(getSettings().language);
        const msg = e.issues
          .map((i) => m.inputErrors[i.message] ?? i.message)
          .join("; ");
        throw new Error(`invalid_input: ${msg || m.invalidInputFallback}`);
      }
      throw new Error(`unknown: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
}

/** Рассылка события всем окнам (main → renderer). */
function broadcast<E extends keyof IpcEvents>(
  channel: E,
  payload: IpcEvents[E],
): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

/** Инструкция по cookies (README на GitHub) — якорь troubleshooting по языку. */
const COOKIES_HELP_URL: Record<Language, string> = {
  ru: "https://github.com/zaslavskij/yt-desktop/blob/main/README.ru.md#если-cookies-не-работают",
  en: "https://github.com/zaslavskij/yt-desktop/blob/main/README.md#if-cookies-dont-work",
};

let eventsWired = false;

export function registerIpc(): void {
  /* ---------- события задач → окна ---------- */

  if (!eventsWired) {
    eventsWired = true;
    jobEvents.on("updated", (job) => broadcast("jobs:updated", job));
    jobEvents.on("deleted", (id) => broadcast("jobs:deleted", id));
  }

  /* ---------- jobs ---------- */

  safeHandle("jobs:create", (_event, data) => {
    const input = createJobSchema.parse(data);
    return createJob(input);
  });

  safeHandle("jobs:createMany", (_event, data) => {
    const input = createJobsSchema.parse(data);
    return createJobs(input);
  });

  safeHandle("jobs:list", () => listJobs());

  safeHandle("jobs:cancel", (_event, data) => {
    const { id } = z.object({ id: z.string() }).parse(data);
    cancelJob(id);
  });

  safeHandle("jobs:delete", (_event, data) => {
    const { id } = z.object({ id: z.string() }).parse(data);
    deleteJob(id);
  });

  safeHandle("jobs:probe", async (_event, data) => {
    const { url, forceVideo } = probeSchema.parse(data);
    return probeMedia(url, { forceVideo });
  });

  /* ---------- files ---------- */

  safeHandle("files:pickDir", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  safeHandle("files:pickFile", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openFile"],
      // cookies.txt (Netscape) — экспорт расширением браузера
      filters: [{ name: "Cookies (Netscape)", extensions: ["txt"] }],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  safeHandle("files:reveal", (_event, data) => {
    const { filePath } = z.object({ filePath: z.string() }).parse(data);
    shell.showItemInFolder(filePath);
  });

  /* ---------- cookies ---------- */

  safeHandle("cookies:check", (_event, data) => {
    const { browser } = cookiesCheckSchema.parse(data);
    return cookiesAccessStatus(browser);
  });

  /* ---------- settings ---------- */

  safeHandle("settings:get", () => getSettings());

  safeHandle("settings:set", (_event, data) => {
    return updateSettings(settingsPatchSchema.parse(data));
  });

  /* ---------- app ---------- */

  safeHandle("app:version", () => app.getVersion());

  // Системные настройки → Privacy & Security → Full Disk Access:
  // быстрый переход из ошибки cookies_failed (TCC-блокировка данных браузера)
  safeHandle("app:openPrivacySettings", () => {
    void shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles",
    );
  });

  // Инструкция «Если cookies не работают» — README на GitHub, по языку настроек
  safeHandle("app:openHelp", () => {
    void shell.openExternal(COOKIES_HELP_URL[getSettings().language]);
  });
}
