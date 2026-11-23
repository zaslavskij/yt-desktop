import { contextBridge, ipcRenderer } from "electron";

/**
 * Типизированный API, доступный в renderer через window.api.
 * Каждый метод — обёртка над ipcRenderer.invoke.
 */
const api = {
  /* jobs */
  jobs: {
    create: (data: {
      url: string;
      audioOnly?: boolean;
      videoQuality?: string;
      videoHeight?: number | null;
      audioQuality?: string;
    }) => ipcRenderer.invoke("jobs:create", data),
    list: () => ipcRenderer.invoke("jobs:list"),
    cancel: (id: string) => ipcRenderer.invoke("jobs:cancel", { id }),
    delete: (id: string) => ipcRenderer.invoke("jobs:delete", { id }),
    probe: (url: string) => ipcRenderer.invoke("jobs:probe", { url }),
    onProgress: (
      cb: (data: {
        jobId: string;
        progress: number;
        speed: string | null;
      }) => void,
    ) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        data: { jobId: string; progress: number; speed: string | null },
      ) => cb(data);
      ipcRenderer.on("jobs:progress", handler);
      return () => {
        ipcRenderer.removeListener("jobs:progress", handler);
      };
    },
    onUpdated: (cb: (job: Record<string, unknown>) => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        job: Record<string, unknown>,
      ) => cb(job);
      ipcRenderer.on("jobs:updated", handler);
      return () => {
        ipcRenderer.removeListener("jobs:updated", handler);
      };
    },
  },
  /* files */
  files: {
    pickDir: () => ipcRenderer.invoke("files:pickDir"),
    reveal: (filePath: string) =>
      ipcRenderer.invoke("files:reveal", { filePath }),
  },
  /* settings */
  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    set: (patch: Record<string, unknown>) =>
      ipcRenderer.invoke("settings:set", patch),
  },
} as const;

contextBridge.exposeInMainWorld("api", api);

export type AppAPI = typeof api;
