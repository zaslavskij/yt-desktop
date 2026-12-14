/**
 * Публичный API воркера загрузок (фасад: репозиторий + очередь + раннер).
 * Не зависит от Electron: события уходят в jobEvents (см. events.ts),
 * папка загрузок инжектируется через initWorker (в проде — из настроек).
 */
import path from "path";
import { JobStore } from "./jobStore";
import type { JobStorage } from "./jobStorage";
import { createJobQueue } from "./queue";
import { createJobRunner, type RunnerDeps } from "./jobRunner";
import {
  cookiesArgs,
  jsRuntimeArgs,
  remoteComponentsArgs,
  summarizeFormats,
} from "./formats";
import { classifyYtdlpError, classifiedMessage } from "./ytdlpErrors";
import { runYtDlp } from "./ytDlp";
import { ytdlpBin, jsRuntimeBin } from "../paths";
import { IpcError } from "../../shared/types";
import { messages } from "../../shared/i18n";
import type { CreateJobInput, Job, ProbeResult } from "../../shared/types";

export type WorkerDeps = RunnerDeps & {
  /** Хранилище истории задач (персист в jobs.json); без него — только память. */
  storage?: JobStorage | null;
};

export type WorkerApi = {
  createJob: (input: CreateJobInput) => Job;
  listJobs: () => Job[];
  cancelJob: (id: string) => void;
  deleteJob: (id: string) => void;
  /** Проба метаданных URL без скачивания (yt-dlp -J). */
  probeUrl: (url: string) => Promise<ProbeResult>;
  /** Дописывает отложенную историю задач (вызывается при выходе из приложения). */
  flush: () => void;
  /** Подключает зависимости (вызывается один раз при старте приложения). */
  init: (next: Partial<WorkerDeps>) => void;
};

/** Создаёт независимый экземпляр воркера со своим состоянием (удобно в тестах). */
export function createWorker(next: Partial<WorkerDeps> = {}): WorkerApi {
  const deps: WorkerDeps = {
    downloadsDir: () => path.join(process.env.HOME ?? "", "Downloads"),
    // Язык строк ошибок по умолчанию — русский (в проде инжектируется
    // из настроек через initWorker, как и downloadsDir)
    language: () => "ru",
    // Cookies из браузера по умолчанию выключены (в проде — из настроек)
    cookiesFromBrowser: () => null,
    // Файл cookies.txt по умолчанию не используется (в проде — из настроек)
    cookiesFile: () => null,
    ...next,
  };
  const store = new JobStore();
  const runner = createJobRunner(store, deps);
  const queue = createJobQueue(store, runner.runJob);
  let hydrated = false;

  /** Гидратация истории из хранилища (один раз за жизнь воркера). */
  const hydrate = (): void => {
    if (hydrated || !deps.storage) return;
    hydrated = true;
    store.restore(deps.storage.load(), deps.language());
  };

  // История задач + авто-продолжение восстановленных pending-задач
  if (deps.storage) store.setStorage(deps.storage);
  hydrate();
  queue.schedule();

  return {
    createJob: (input) => {
      const job = store.create(input);
      queue.schedule();
      return job;
    },
    listJobs: () => store.list(),
    cancelJob: runner.cancelJob,
    deleteJob: runner.deleteJob,
    probeUrl: async (url) => {
      // Каталог сообщений на языке из настроек (шаблоны ошибок yt-dlp)
      const m = messages(deps.language());
      const bin = ytdlpBin();
      const res = await runYtDlp(bin, [
        "-J",
        "--no-playlist",
        ...jsRuntimeArgs(jsRuntimeBin()),
        ...remoteComponentsArgs(),
        ...cookiesArgs(deps.cookiesFromBrowser(), deps.cookiesFile()),
        url,
      ]);
      if (res.code !== 0) {
        // Бот-челлендж / 429 / сбой cookies — понятная ошибка вместо сырого вывода
        const cls = classifyYtdlpError(res.stderrTail);
        if (cls)
          throw new IpcError(
            cls,
            classifiedMessage(
              m,
              cls,
              res.stderrTail,
              deps.cookiesFromBrowser(),
            ),
          );
        throw new IpcError(
          "probe_failed",
          m.domain.probeExit(res.code, res.stderrTail),
        );
      }
      try {
        return summarizeFormats(JSON.parse(res.stdout));
      } catch (e) {
        throw new IpcError(
          "probe_failed",
          m.domain.parseMetadata((e as Error).message),
        );
      }
    },
    flush: () => store.flush(),
    init: (patch) => {
      Object.assign(deps, patch);
      if (patch.storage !== undefined) store.setStorage(patch.storage ?? null);
      hydrate();
      queue.schedule();
    },
  };
}

/* ---------- Модульный синглтон (prod + тесты) ---------- */

const defaultWorker = createWorker();

export const createJob = defaultWorker.createJob;
export const listJobs = defaultWorker.listJobs;
export const cancelJob = defaultWorker.cancelJob;
export const deleteJob = defaultWorker.deleteJob;

/** Подключает зависимости (вызывается один раз при старте приложения). */
export function initWorker(next: Partial<WorkerDeps>): void {
  defaultWorker.init(next);
}

/** Дописывает отложенную историю задач (вызывается при выходе из приложения). */
export function flushJobs(): void {
  defaultWorker.flush();
}

/** Проба метаданных URL без скачивания (yt-dlp -J). */
export const probeUrl = defaultWorker.probeUrl;
