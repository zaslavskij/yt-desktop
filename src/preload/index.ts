/**
 * Типизированный API, доступный в renderer через window.api.
 * Типы входов/выходов берутся из IPC-контракта (shared/types.ts):
 * IpcChannels для invoke, IpcEvents для подписок.
 */
import { contextBridge, ipcRenderer } from "electron";
import type { IpcChannels, IpcEvents } from "../shared/types";

function invoke<C extends keyof IpcChannels>(
  channel: C,
  input?: IpcChannels[C]["input"],
): Promise<IpcChannels[C]["output"]> {
  return ipcRenderer.invoke(channel, input) as Promise<
    IpcChannels[C]["output"]
  >;
}

/** Подписка на событие main → renderer; возвращает функцию отписки. */
function on<E extends keyof IpcEvents>(
  channel: E,
  cb: (payload: IpcEvents[E]) => void,
): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: IpcEvents[E]) =>
    cb(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

const api = {
  /* jobs */
  jobs: {
    create: (input: IpcChannels["jobs:create"]["input"]) =>
      invoke("jobs:create", input),
    createMany: (input: IpcChannels["jobs:createMany"]["input"]) =>
      invoke("jobs:createMany", input),
    list: () => invoke("jobs:list"),
    cancel: (id: string) => invoke("jobs:cancel", { id }),
    delete: (id: string) => invoke("jobs:delete", { id }),
    probe: (url: string, forceVideo?: boolean) =>
      invoke("jobs:probe", { url, forceVideo }),
    onUpdated: (cb: (job: IpcEvents["jobs:updated"]) => void) =>
      on("jobs:updated", cb),
    onDeleted: (cb: (id: IpcEvents["jobs:deleted"]) => void) =>
      on("jobs:deleted", cb),
  },
  /* files */
  files: {
    pickDir: () => invoke("files:pickDir"),
    pickFile: () => invoke("files:pickFile"),
    reveal: (filePath: string) => invoke("files:reveal", { filePath }),
  },
  /* cookies */
  cookies: {
    check: (browser: IpcChannels["cookies:check"]["input"]["browser"]) =>
      invoke("cookies:check", { browser }),
  },
  /* settings */
  settings: {
    get: () => invoke("settings:get"),
    set: (patch: IpcChannels["settings:set"]["input"]) =>
      invoke("settings:set", patch),
  },
  /* app */
  app: {
    version: () => invoke("app:version"),
    openPrivacySettings: () => invoke("app:openPrivacySettings"),
    openHelp: () => invoke("app:openHelp"),
  },
} as const;

contextBridge.exposeInMainWorld("api", api);

export type AppAPI = typeof api;
