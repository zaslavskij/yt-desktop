/**
 * Двухфазный запуск задач: заголовок → загрузка (доменный слой + инфраструктура yt-dlp).
 * Не зависит от Electron: события уходят в jobEvents (см. events.ts),
 * папка загрузок инжектируется через RunnerDeps.
 */
import path from "path";
import fs from "fs";
import type { ChildProcess } from "child_process";
import {
  removeJobFiles,
  pickDownloadedFile,
  renameDownloadedFile,
} from "../files";
import {
  buildYtdlpArgs,
  cookiesArgs,
  jsRuntimeArgs,
  remoteComponentsArgs,
} from "./formats";
import { parseProgressLine } from "./progress";
import { runYtDlp } from "./ytDlp";
import { classifyYtdlpError, classifiedMessage } from "./ytdlpErrors";
import { ytdlpBin, ffmpegDir, jsRuntimeBin } from "../paths";
import { messages } from "../../shared/i18n";
import type { JobStore } from "./jobStore";
import type { CookiesBrowser, ErrorCode, Language } from "../../shared/types";

const log = (jobId: string, msg: string) =>
  console.log(`[worker][${jobId}] ${msg}`);
const logErr = (jobId: string, msg: string) =>
  console.error(`[worker][${jobId}] ${msg}`);
const sigkillDelayMs = () =>
  Number(process.env.CANCEL_SIGKILL_DELAY_MS ?? 5000);

class JobFailure extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "JobFailure";
  }
}

type RunningJob = { proc: ChildProcess | null; cancelled: boolean };

export type RunnerDeps = {
  /** Папка загрузок (в проде — settings.downloadsDir). */
  downloadsDir: () => string;
  /** Язык строк ошибок (в проде — settings.language). */
  language: () => Language;
  /**
   * Браузер для cookies (--cookies-from-browser); null — не использовать.
   * В проде — settings.cookiesFromBrowser.
   */
  cookiesFromBrowser: () => CookiesBrowser | null;
  /**
   * Файл cookies.txt (--cookies); null — не использовать. Имеет приоритет
   * над cookiesFromBrowser. В проде — settings.cookiesFile.
   */
  cookiesFile: () => string | null;
};

export type JobRunner = {
  runJob: (jobId: string) => Promise<void>;
  cancelJob: (jobId: string) => void;
  deleteJob: (jobId: string) => void;
};

export function createJobRunner(store: JobStore, deps: RunnerDeps): JobRunner {
  const running = new Map<string, RunningJob>();

  function cancelJob(jobId: string): void {
    const job = store.get(jobId);
    if (!job) return;
    // Отмена применима только к активным задачам: done/error/cancelled
    // не трогаем (иначе «done» превратилась бы в «cancelled»)
    if (job.status !== "pending" && job.status !== "processing") return;
    const r = running.get(jobId);
    if (r) {
      r.cancelled = true;
      r.proc?.kill("SIGTERM");
      setTimeout(() => {
        try {
          r.proc?.kill("SIGKILL");
        } catch {
          /* процесс уже завершился */
        }
      }, sigkillDelayMs());
    }
    store.update(jobId, { status: "cancelled", speed: null });
    log(jobId, "cancelled");
  }

  function deleteJob(jobId: string): void {
    const job = store.get(jobId);
    if (!job) return;
    if (job.status === "pending" || job.status === "processing")
      cancelJob(jobId);
    if (job.filePath) {
      try {
        fs.unlinkSync(job.filePath);
      } catch {
        /* файл уже удалён */
      }
    }
    // Мусор yt-dlp: `${jobId}.*` (в т.ч. .part), если остался
    removeJobFiles(deps.downloadsDir(), jobId);
    store.remove(jobId);
  }

  async function runJob(jobId: string): Promise<void> {
    const job = store.get(jobId);
    if (!job) return;
    const dlDir = deps.downloadsDir();
    // Каталог сообщений на языке из настроек (шаблоны ошибок yt-dlp)
    const m = messages(deps.language());

    const rj: RunningJob = { proc: null, cancelled: false };
    running.set(jobId, rj);

    try {
      store.update(jobId, { status: "processing" });
      log(jobId, `processing url=${job.url}`);

      // Фаза 1: заголовок (пропускаем, если известен из пробы плейлиста —
      // экономим запуск yt-dlp на каждый ролик)
      let title = job.title ?? null;
      if (!title) {
        log(jobId, "fetching title…");
        const titleRes = await runYtDlp(
          ytdlpBin(),
          [
            "--print",
            "%(title)s",
            "--no-playlist",
            ...jsRuntimeArgs(jsRuntimeBin()),
            ...remoteComponentsArgs(),
            ...cookiesArgs(deps.cookiesFromBrowser(), deps.cookiesFile()),
            job.url,
          ],
          { onSpawn: (proc) => (rj.proc = proc) },
        );
        if (rj.cancelled) return;
        if (titleRes.code !== 0) {
          const tail = titleRes.stderrTail;
          logErr(jobId, `title failed [exit ${titleRes.code}]: ${tail}`);
          // Бот-челлендж / 429 / сбой cookies — понятная ошибка вместо сырого вывода
          const cls = classifyYtdlpError(tail);
          throw new JobFailure(
            cls ?? "title_failed",
            cls
              ? classifiedMessage(m, cls, tail, deps.cookiesFromBrowser())
              : m.domain.titleFailed(titleRes.code, tail),
          );
        }
        title = titleRes.stdout.trim() || jobId;
        store.update(jobId, { title });
      }

      // Фаза 2: загрузка
      const outputTemplate = path.join(dlDir, `${jobId}.%(ext)s`);
      log(jobId, `downloading to ${outputTemplate}`);

      const dir = ffmpegDir();
      const rt = jsRuntimeBin();
      const args = buildYtdlpArgs(
        {
          url: job.url,
          outputTemplate,
          audioOnly: job.audioOnly,
          videoQuality: job.videoQuality,
          videoHeight: job.videoHeight,
          audioQuality: job.audioQuality,
        },
        dir,
        rt,
        deps.cookiesFromBrowser(),
        deps.cookiesFile(),
      );
      const res = await runYtDlp(ytdlpBin(), args, {
        onSpawn: (proc) => (rj.proc = proc),
        onStdoutLine: (line) => {
          const info = parseProgressLine(line);
          if (!info) return;
          store.update(jobId, { progress: info.progress, speed: info.speed });
        },
      });
      if (rj.cancelled) return;
      if (res.code !== 0) {
        const tail = res.stderrTail;
        logErr(
          jobId,
          `download failed [exit ${res.code}]: ${tail || "(пусто)"}`,
        );
        // Бот-челлендж / 429 / сбой cookies — понятная ошибка вместо сырого вывода
        const cls = classifyYtdlpError(tail);
        throw new JobFailure(
          cls ?? "download_failed",
          cls
            ? classifiedMessage(m, cls, tail, deps.cookiesFromBrowser())
            : m.domain.ytdlpExit(res.code, tail),
        );
      }

      const files = fs.readdirSync(dlDir).filter((f) => f.startsWith(jobId));
      const downloadedFile = pickDownloadedFile(files);
      if (!downloadedFile)
        throw new JobFailure("file_missing", m.domain.fileMissing);
      // Переименовываем `${jobId}.*` в имя по заголовку; для плейлиста —
      // в подпапку с префиксом индекса («Плейлист/01 - Заголовок.mp4»).
      // fileName — фактическое имя на диске (учитывает коллизии)
      const filePath = renameDownloadedFile(dlDir, downloadedFile, title, {
        indexPrefix: job.playlist?.index ?? null,
        subfolder: job.playlist?.title ?? null,
      });
      const fileName = path.basename(filePath);
      const fileSize = fs.statSync(filePath).size;

      log(jobId, `done — ${filePath} (${fileSize} bytes)`);
      if (rj.cancelled) return;
      store.update(jobId, {
        status: "done",
        filePath,
        fileName,
        fileSize,
        progress: 100,
        speed: null,
      });
    } catch (e) {
      if (rj.cancelled) {
        log(jobId, "cancelled during run");
        return;
      }
      const code: ErrorCode =
        e instanceof JobFailure ? e.code : "download_failed";
      const message = e instanceof Error ? e.message : String(e);
      logErr(jobId, `failed [${code}] — ${message}`);
      removeJobFiles(dlDir, jobId);
      store.update(jobId, {
        status: "error",
        error: code,
        errorDetail: message,
        speed: null,
      });
    } finally {
      if (rj.cancelled) removeJobFiles(dlDir, jobId);
      running.delete(jobId);
    }
  }

  return { runJob, cancelJob, deleteJob };
}
