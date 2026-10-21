import path from "path";
import fs from "fs";
import os from "os";
import { spawn, type ChildProcess } from "child_process";
import { BrowserWindow } from "electron";
import { removeJobFiles, pickDownloadedFile, sanitizeFileName } from "../files";
import {
  buildYtdlpArgs,
  type AudioQuality,
  type VideoQuality,
} from "./formats";
import { parseProgressLine } from "./progress";
import { type ErrorCode } from "./errors";
import { ytdlpBin, ffmpegDir, jsRuntimeBin } from "../paths";
import type { Job } from "../../shared/types";

const MAX_CONCURRENT = 1;
const log = (jobId: string, msg: string) =>
  console.log(`[worker][${jobId}] ${msg}`);
const logErr = (jobId: string, msg: string) =>
  console.error(`[worker][${jobId}] ${msg}`);
const STDERR_TAIL_BYTES = 8192;
const sigkillDelayMs = () =>
  Number(process.env.CANCEL_SIGKILL_DELAY_MS ?? 5000);

/** Аргументы --js-runtimes для yt-dlp (deno из sidecar/PATH, node/bun как fallback). */
function jsRuntimeArgs(): string[] {
  const rt = jsRuntimeBin();
  if (!rt) return [];
  return ["--js-runtimes", `${rt.name}:${rt.bin}`];
}

function tailLines(text: string, max = 3): string {
  return text
    .trim()
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-max)
    .join(" | ");
}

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

/* ---------- In-memory хранилище ---------- */

const jobs = new Map<string, Job>();
const running = new Map<string, RunningJob>();
let queueBusy = false;

function emitJobUpdate(job: Job): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send("jobs:updated", { ...job });
  }
}

function emitProgress(
  jobId: string,
  progress: number,
  speed: string | null,
): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed())
      win.webContents.send("jobs:progress", { jobId, progress, speed });
  }
}

function updateJob(jobId: string, patch: Partial<Job>): void {
  const job = jobs.get(jobId);
  if (!job) return;
  Object.assign(job, patch);
  emitJobUpdate({ ...job });
}

/* ---------- Публичный API ---------- */

export function createJob(input: {
  url: string;
  audioOnly: boolean;
  videoQuality: VideoQuality;
  audioQuality: AudioQuality;
}): Job {
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const job: Job = {
    id,
    url: input.url,
    status: "pending",
    title: null,
    progress: 0,
    speed: null,
    audioOnly: input.audioOnly,
    videoQuality: input.videoQuality,
    audioQuality: input.audioQuality,
    error: null,
    errorDetail: null,
    filePath: null,
    fileName: null,
    fileSize: null,
    createdAt: now,
  };
  jobs.set(id, job);
  emitJobUpdate({ ...job });
  processNext();
  return { ...job };
}

export function listJobs(): Job[] {
  return [...jobs.values()].map((j) => ({ ...j }));
}

export function cancelJob(jobId: string): void {
  const job = jobs.get(jobId);
  if (!job) return;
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
  updateJob(jobId, { status: "cancelled", speed: null });
  log(jobId, "cancelled");
}

export function deleteJob(jobId: string): void {
  const job = jobs.get(jobId);
  if (!job) return;
  if (job.status === "pending" || job.status === "processing") cancelJob(jobId);
  if (job.filePath) {
    try {
      fs.unlinkSync(job.filePath);
    } catch {
      /* файл уже удалён */
    }
  }
  jobs.delete(jobId);
}

/* ---------- Проба метаданных ---------- */

export async function probeUrl(url: string) {
  const { summarizeFormats } = await import("./formats");
  const bin = ytdlpBin();
  return new Promise<import("../../shared/types").ProbeResult>(
    (resolve, reject) => {
      const proc = spawn(
        bin,
        ["-J", "--no-playlist", ...jsRuntimeArgs(), url],
        { stdio: ["ignore", "pipe", "pipe"] },
      );
      let stdout = "";
      let stderr = "";
      proc.stdout?.on("data", (d: Buffer) => (stdout += d));
      proc.stderr?.on(
        "data",
        (d: Buffer) => (stderr = (stderr + d).slice(-STDERR_TAIL_BYTES)),
      );
      proc.on("close", (code) => {
        if (code !== 0) {
          reject(new Error(`yt-dlp -J exited ${code}: ${tailLines(stderr)}`));
          return;
        }
        try {
          resolve(summarizeFormats(JSON.parse(stdout)));
        } catch (e) {
          reject(
            new Error(
              `Не удалось разобрать метаданные: ${(e as Error).message}`,
            ),
          );
        }
      });
      proc.on("error", (e) => reject(e));
    },
  );
}

/* ---------- Очередь ---------- */

function processNext(): void {
  if (queueBusy) return;
  const activeCount = [...running.values()].length;
  if (activeCount >= MAX_CONCURRENT) return;
  const pending = [...jobs.values()].find((j) => j.status === "pending");
  if (!pending) return;
  queueBusy = true;
  runJob(pending.id).finally(() => {
    queueBusy = false;
    processNext();
  });
}

/* ---------- Двухфазный воркер ---------- */

const homeDir = () => os.homedir();

async function runJob(jobId: string): Promise<void> {
  const job = jobs.get(jobId);
  if (!job) return;
  const dlDir = path.join(homeDir(), "Downloads");

  const rj: RunningJob = { proc: null, cancelled: false };
  running.set(jobId, rj);

  try {
    updateJob(jobId, { status: "processing" });
    log(jobId, `processing url=${job.url}`);

    // Фаза 1: заголовок
    log(jobId, "fetching title…");
    const titleProc = spawn(
      ytdlpBin(),
      ["--print", "%(title)s", "--no-playlist", ...jsRuntimeArgs(), job.url],
      {
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    rj.proc = titleProc;

    let title = "";
    let titleStderr = "";
    await new Promise<void>((resolve, reject) => {
      titleProc.stdout?.on("data", (d: Buffer) => (title += d));
      titleProc.stderr?.on("data", (d: Buffer) => (titleStderr += d));
      titleProc.on("close", (code) => {
        if (rj.cancelled) return resolve();
        if (code === 0) {
          title = title.trim() || jobId;
          resolve();
        } else {
          const tail = tailLines(titleStderr);
          logErr(jobId, `title failed [exit ${code}]: ${tail}`);
          reject(
            new JobFailure(
              "title_failed",
              `yt-dlp title exited ${code}${tail ? ` — ${tail}` : ""}`,
            ),
          );
        }
      });
      titleProc.on("error", (e) =>
        reject(new JobFailure("title_failed", e.message)),
      );
    });

    if (rj.cancelled) return;
    updateJob(jobId, { title });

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
        audioQuality: job.audioQuality,
      },
      dir,
      rt,
    );
    const proc = spawn(ytdlpBin(), args, { stdio: ["ignore", "pipe", "pipe"] });
    rj.proc = proc;

    await new Promise<void>((resolve, reject) => {
      let stdoutBuf = "";
      let stderr = "";
      proc.stdout?.on("data", (chunk: Buffer) => {
        stdoutBuf += chunk.toString().replace(/\r/g, "\n");
        const lines = stdoutBuf.split("\n");
        stdoutBuf = lines.pop()!;
        for (const line of lines) {
          const info = parseProgressLine(line);
          if (!info) continue;
          emitProgress(jobId, info.progress, info.speed);
          updateJob(jobId, { progress: info.progress, speed: info.speed });
        }
      });
      proc.stderr?.on("data", (d: Buffer) => {
        stderr = (stderr + d).slice(-STDERR_TAIL_BYTES);
      });
      proc.on("close", (code) => {
        if (code === 0) {
          resolve();
          return;
        }
        const tail = tailLines(stderr);
        logErr(jobId, `download failed [exit ${code}]: ${tail || "(пусто)"}`);
        reject(
          new JobFailure(
            "download_failed",
            `yt-dlp exited ${code}${tail ? ` — ${tail}` : ""}`,
          ),
        );
      });
      proc.on("error", (e) =>
        reject(new JobFailure("download_failed", e.message)),
      );
    });

    if (rj.cancelled) return;

    const files = fs.readdirSync(dlDir).filter((f) => f.startsWith(jobId));
    const downloadedFile = pickDownloadedFile(files);
    if (!downloadedFile)
      throw new JobFailure("file_missing", "Файл не найден после загрузки");
    const filePath = path.join(dlDir, downloadedFile);
    const fileSize = fs.statSync(filePath).size;
    const ext = path.extname(downloadedFile);
    const fileName = `${sanitizeFileName(title)}${ext}`;

    log(jobId, `done — ${filePath} (${fileSize} bytes)`);
    if (rj.cancelled) return;
    updateJob(jobId, {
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
    updateJob(jobId, {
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
