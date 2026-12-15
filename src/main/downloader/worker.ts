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
  looksLikePlaylistUrl,
  remoteComponentsArgs,
  summarizeFormats,
  summarizePlaylist,
} from "./formats";
import { classifyYtdlpError, classifiedMessage } from "./ytdlpErrors";
import { runYtDlp } from "./ytDlp";
import { ytdlpBin, jsRuntimeBin } from "../paths";
import { IpcError } from "../../shared/types";
import { messages } from "../../shared/i18n";
import type {
  CreateJobInput,
  CreateJobsInput,
  Job,
  MediaProbe,
} from "../../shared/types";

export type WorkerDeps = RunnerDeps & {
  /** Хранилище истории задач (персист в jobs.json); без него — только память. */
  storage?: JobStorage | null;
};

export type WorkerApi = {
  createJob: (input: CreateJobInput) => Job;
  /** Разворачивает плейлист в N задач с общим playlist.id. */
  createJobs: (input: CreateJobsInput) => Job[];
  listJobs: () => Job[];
  cancelJob: (id: string) => void;
  deleteJob: (id: string) => void;
  /**
   * Проба метаданных URL без скачивания: плейлист (flat-состав) или
   * одиночное видео (yt-dlp -J). forceVideo — принудительно как видео.
   */
  probeMedia: (
    url: string,
    opts?: { forceVideo?: boolean },
  ) => Promise<MediaProbe>;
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

  /** Запуск пробы yt-dlp с разбором JSON и классификацией ошибок. */
  const runJsonProbe = async (args: string[]): Promise<unknown> => {
    // Каталог сообщений на языке из настроек (шаблоны ошибок yt-dlp)
    const m = messages(deps.language());
    const res = await runYtDlp(ytdlpBin(), args);
    if (res.code !== 0) {
      // Бот-челлендж / 429 / сбой cookies — понятная ошибка вместо сырого вывода
      const cls = classifyYtdlpError(res.stderrTail);
      if (cls)
        throw new IpcError(
          cls,
          classifiedMessage(m, cls, res.stderrTail, deps.cookiesFromBrowser()),
        );
      throw new IpcError(
        "probe_failed",
        m.domain.probeExit(res.code, res.stderrTail),
      );
    }
    try {
      return JSON.parse(res.stdout);
    } catch (e) {
      throw new IpcError(
        "probe_failed",
        m.domain.parseMetadata((e as Error).message),
      );
    }
  };

  return {
    createJob: (input) => {
      const job = store.create(input);
      queue.schedule();
      return job;
    },
    createJobs: (input) => {
      // Общий id группы: задачи связываются в плейлист в таблице загрузок.
      // Повторы роликов (один URL) — одна задача: дедуплим до создания,
      // чтобы index/total в группе были согласованы.
      const playlistId = crypto.randomUUID();
      const entries = input.entries.filter(
        (e, i) => input.entries.findIndex((x) => x.url === e.url) === i,
      );
      const jobs = entries.map((entry, i) =>
        store.create({
          url: entry.url,
          audioOnly: input.audioOnly,
          videoQuality: input.videoQuality,
          videoHeight: input.videoHeight,
          audioQuality: input.audioQuality,
          // Заголовок из пробы — фаза получения названия пропускается
          title: entry.title ?? null,
          playlist: {
            id: playlistId,
            title: input.playlistTitle,
            index: i + 1,
            total: entries.length,
          },
        }),
      );
      queue.schedule();
      return jobs;
    },
    listJobs: () => store.list(),
    cancelJob: runner.cancelJob,
    deleteJob: runner.deleteJob,
    probeMedia: async (url, opts) => {
      const commonArgs = [
        ...jsRuntimeArgs(jsRuntimeBin()),
        ...remoteComponentsArgs(),
        ...cookiesArgs(deps.cookiesFromBrowser(), deps.cookiesFile()),
      ];
      // Ссылка «похожа на плейлист» — быстрая flat-проба состава
      // (один запрос, без резолва форматов каждого ролика)
      if (!opts?.forceVideo && looksLikePlaylistUrl(url)) {
        const raw = await runJsonProbe([
          "-J",
          "--flat-playlist",
          ...commonArgs,
          url,
        ]);
        const playlist = summarizePlaylist(raw, url);
        if (playlist) return playlist;
      }
      // Одиночное видео (или flat-проба вернула видео) — полная проба форматов
      const raw = await runJsonProbe([
        "-J",
        "--no-playlist",
        ...commonArgs,
        url,
      ]);
      return { kind: "video", ...summarizeFormats(raw) };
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
export const createJobs = defaultWorker.createJobs;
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

/** Проба метаданных URL без скачивания: плейлист или одиночное видео. */
export const probeMedia = defaultWorker.probeMedia;
