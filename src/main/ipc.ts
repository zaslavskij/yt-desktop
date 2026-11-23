import { ipcMain, dialog, shell } from "electron";
import os from "os";
import { z } from "zod";
import {
  createJob,
  listJobs,
  cancelJob,
  deleteJob,
  probeUrl,
} from "./downloader/worker";
import {
  createJobSchema,
  probeSchema,
  videoQualitySchema,
} from "../shared/types";
import type { AppSettings } from "../shared/types";

let settings: AppSettings = {
  downloadsDir: os.homedir() + "/Downloads",
  videoQuality: "max",
  audioQuality: "high",
  audioOnly: false,
};

function safeHandle(
  channel: string,
  handler: (
    event: Electron.IpcMainInvokeEvent,
    ...args: unknown[]
  ) => Promise<unknown> | unknown,
) {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      return await handler(event, ...args);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      throw new Error(message);
    }
  });
}

export function registerIpc(): void {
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

  safeHandle("settings:get", () => ({ ...settings }));

  safeHandle("settings:set", (_event, data) => {
    const patch = z
      .object({
        downloadsDir: z.string().optional(),
        videoQuality: videoQualitySchema.optional(),
        audioQuality: z.enum(["high", "low"]).optional(),
        audioOnly: z.boolean().optional(),
      })
      .parse(data);
    settings = { ...settings, ...patch };
    return { ...settings };
  });
}
