/**
 * IPC-слой (delivery): типизированные обработчики на базе IpcChannels,
 * трансляция событий задач в окна. Валидация входных данных — zod.
 */
import { app, ipcMain, dialog, shell, BrowserWindow } from "electron";
import { z } from "zod";
import {
  createJob,
  listJobs,
  cancelJob,
  deleteJob,
  probeUrl,
} from "./downloader/worker";
import { jobEvents } from "./downloader/events";
import { getSettings, updateSettings } from "./settings";
import { messages } from "../shared/i18n";
import {
  IpcError,
  createJobSchema,
  probeSchema,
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
    const { url } = probeSchema.parse(data);
    return probeUrl(url);
  });

  /* ---------- files ---------- */

  safeHandle("files:pickDir", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  safeHandle("files:reveal", (_event, data) => {
    const { filePath } = z.object({ filePath: z.string() }).parse(data);
    shell.showItemInFolder(filePath);
  });

  /* ---------- settings ---------- */

  safeHandle("settings:get", () => getSettings());

  safeHandle("settings:set", (_event, data) => {
    return updateSettings(settingsPatchSchema.parse(data));
  });

  /* ---------- app ---------- */

  safeHandle("app:version", () => app.getVersion());
}
