/**
 * Интеграционные тесты воркера (очередь, фазы, отмена, удаление)
 * на фейковом yt-dlp (tests/fixtures/fake-yt-dlp.mjs).
 * Воркер не зависит от Electron — тестируется в чистом Node.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import {
  createJob,
  createJobs,
  listJobs,
  cancelJob,
  deleteJob,
  probeMedia,
  initWorker,
  createWorker,
} from "../src/main/downloader/worker";
import { createFileJobStorage } from "../src/main/downloader/jobStorage";
import type { CreateJobInput, Job } from "../src/shared/types";

const FAKE_YTDLP = path.resolve("tests/fixtures/fake-yt-dlp.mjs");

let tmpDir: string;
let logFile: string;

function makeInput(over: Partial<CreateJobInput> = {}): CreateJobInput {
  return {
    url: "https://example.com/watch?v=test",
    audioOnly: false,
    videoQuality: "max",
    videoHeight: null,
    audioQuality: "high",
    ...over,
  };
}

function jobById(id: string): Job | undefined {
  return listJobs().find((j) => j.id === id);
}

async function waitUntil(
  fn: () => boolean,
  what: string,
  timeoutMs = 8000,
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`waitUntil: таймаут — ${what}`);
}

/** Файлы задачи `${jobId}.*` в папке загрузок. */
function jobFiles(jobId: string): string[] {
  return fs.readdirSync(tmpDir).filter((f) => f.startsWith(jobId));
}

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-desktop-worker-"));
  logFile = path.join(tmpDir, "fake-ytdlp.log");
  process.env.YTDLP_PATH = FAKE_YTDLP;
  // любой существующий файл, чтобы jsRuntimeBin() не искал рантаймы в PATH
  process.env.DENO_PATH = process.execPath;
  process.env.CANCEL_SIGKILL_DELAY_MS = "50";
  initWorker({ downloadsDir: () => tmpDir });
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  delete process.env.YTDLP_PATH;
  delete process.env.DENO_PATH;
  delete process.env.CANCEL_SIGKILL_DELAY_MS;
  delete process.env.FAKE_YTDLP_MODE;
  delete process.env.FAKE_YTDLP_LOG;
});

beforeEach(() => {
  process.env.FAKE_YTDLP_MODE = "ok";
  delete process.env.FAKE_YTDLP_LOG;
  // Файлы с именами по заголовку («Fake Video*.mp4») пересекаются между тестами
  for (const f of fs.readdirSync(tmpDir)) {
    if (f.startsWith("Fake Video")) fs.unlinkSync(path.join(tmpDir, f));
  }
});

describe("probeMedia", () => {
  it("возвращает видео с уровнями max/medium/min", async () => {
    const result = await probeMedia("https://example.com/watch?v=test");
    expect(result.kind).toBe("video");
    if (result.kind !== "video") throw new Error("ожидалась проба видео");
    expect(result.title).toBe("Fake Video");
    expect(result.duration).toBe(337);
    expect(result.hasVideo).toBe(true);
    expect(result.hasAudio).toBe(true);
    expect(result.videoOptions.map((o) => o.tier)).toEqual([
      "max",
      "medium",
      "min",
    ]);
    // превью — самое большое из thumbnails, thumbnail — одиночное поле
    expect(result.previewUrl).toBe(
      "https://i.ytimg.com/vi/fake/maxresdefault.jpg",
    );
    expect(result.thumbnailUrl).toBe(
      "https://i.ytimg.com/vi/fake/hqdefault.jpg",
    );
  });

  it("ошибка yt-dlp → reject с хвостом stderr", async () => {
    process.env.FAKE_YTDLP_MODE = "probe-fail";
    await expect(probeMedia("https://example.com/x")).rejects.toThrow(
      /yt-dlp -J завершился с кодом 1/,
    );
  });

  it("битый JSON → reject «Не удалось разобрать метаданные»", async () => {
    process.env.FAKE_YTDLP_MODE = "probe-broken";
    await expect(probeMedia("https://example.com/x")).rejects.toThrow(
      /Не удалось разобрать метаданные/,
    );
  });
});

describe("createJob: успешная загрузка", () => {
  it("done: файл, имя из заголовка, прогресс 100", async () => {
    const progress: number[] = [];
    const { jobEvents } = await import("../src/main/downloader/events");
    const onUpdated = (j: Job) => {
      if (j.progress > 0) progress.push(j.progress);
    };
    jobEvents.on("updated", onUpdated);

    const job = createJob(makeInput());
    await waitUntil(
      () => jobById(job.id)?.status === "done",
      "задача завершилась",
    );
    jobEvents.off("updated", onUpdated);

    const done = jobById(job.id)!;
    expect(done.title).toBe("Fake Video");
    expect(done.progress).toBe(100);
    expect(done.filePath).toBe(path.join(tmpDir, "Fake Video.mp4"));
    expect(done.fileName).toBe("Fake Video.mp4");
    expect(done.fileSize).toBeGreaterThan(0);
    expect(fs.existsSync(done.filePath!)).toBe(true);
    // события с прогрессом транслировались
    expect(progress.length).toBeGreaterThan(0);
    deleteJob(job.id);
  });

  it("коллизия имён: второй файл получает суффикс « (2)»", async () => {
    const j1 = createJob(makeInput());
    const j2 = createJob(makeInput());
    await waitUntil(
      () =>
        jobById(j1.id)?.status === "done" && jobById(j2.id)?.status === "done",
      "обе задачи завершились",
    );

    expect(jobById(j1.id)!.fileName).toBe("Fake Video.mp4");
    expect(jobById(j2.id)!.fileName).toBe("Fake Video (2).mp4");
    expect(fs.existsSync(jobById(j1.id)!.filePath!)).toBe(true);
    expect(fs.existsSync(jobById(j2.id)!.filePath!)).toBe(true);

    deleteJob(j1.id);
    deleteJob(j2.id);
  });

  it("очередь: вторая задача стартует после завершения первой", async () => {
    process.env.FAKE_YTDLP_LOG = logFile;
    fs.writeFileSync(logFile, "");

    const j1 = createJob(makeInput());
    const j2 = createJob(makeInput());
    await waitUntil(
      () =>
        jobById(j1.id)?.status === "done" && jobById(j2.id)?.status === "done",
      "обе задачи завершились",
    );

    // фазы записываются в лог как `title:<id>` / `download:<id>`;
    // в title-фазе нет --output, поэтому фейк пишет jobId «out»
    const phases = fs
      .readFileSync(logFile, "utf8")
      .split("\n")
      .filter((l) => /^(title|download):/.test(l));
    expect(phases).toEqual([
      "title:out",
      `download:${j1.id}`,
      "title:out",
      `download:${j2.id}`,
    ]);
    deleteJob(j1.id);
    deleteJob(j2.id);
  });
});

describe("createJob: ошибки и отмена", () => {
  it("fail: статус error (download_failed), частичные файлы удалены", async () => {
    process.env.FAKE_YTDLP_MODE = "fail";
    const job = createJob(makeInput());
    await waitUntil(() => jobById(job.id)?.status === "error", "задача упала");

    const failed = jobById(job.id)!;
    expect(failed.error).toBe("download_failed");
    expect(failed.errorDetail).toMatch(/yt-dlp завершился с кодом 3/);
    expect(jobFiles(job.id)).toEqual([]);
    deleteJob(job.id);
  });

  it("cancel: SIGTERM, статус cancelled, файлы удаляются", async () => {
    process.env.FAKE_YTDLP_MODE = "hang";
    const job = createJob(makeInput());
    // ждём прогресса — значит, фаза загрузки запущена
    await waitUntil(
      () => (jobById(job.id)?.progress ?? 0) > 0,
      "загрузка началась",
    );

    cancelJob(job.id);
    expect(jobById(job.id)?.status).toBe("cancelled");
    // после завершения процесса воркер чистит файлы (в т.ч. .part)
    await waitUntil(() => jobFiles(job.id).length === 0, "файлы удалены");
  });

  it("отмена завершённой задачи не меняет статус", async () => {
    const job = createJob(makeInput());
    await waitUntil(
      () => jobById(job.id)?.status === "done",
      "задача завершилась",
    );

    cancelJob(job.id);

    expect(jobById(job.id)?.status).toBe("done");
    deleteJob(job.id);
  });

  it("отмена упавшей задачи не меняет статус и ошибку", async () => {
    process.env.FAKE_YTDLP_MODE = "fail";
    const job = createJob(makeInput());
    await waitUntil(() => jobById(job.id)?.status === "error", "задача упала");

    cancelJob(job.id);

    expect(jobById(job.id)?.status).toBe("error");
    expect(jobById(job.id)?.error).toBe("download_failed");
    deleteJob(job.id);
  });
});

describe("cookies и классификация ошибок YouTube", () => {
  it("cookies-аргументы уходят во все фазы yt-dlp (probe + title + download)", async () => {
    process.env.FAKE_YTDLP_LOG = logFile;
    fs.writeFileSync(logFile, "");
    const w = createWorker({
      downloadsDir: () => tmpDir,
      cookiesFromBrowser: () => "chrome",
    });
    const job = w.createJob(makeInput());
    await w.probeMedia("https://example.com/watch?v=test");
    await waitUntil(
      () => w.listJobs().find((j) => j.id === job.id)?.status === "done",
      "задача завершилась",
    );

    const argLines = fs
      .readFileSync(logFile, "utf8")
      .split("\n")
      .filter((l) => l.startsWith("args:"));
    expect(argLines).toHaveLength(3);
    for (const line of argLines) {
      expect(line).toContain("--cookies-from-browser chrome");
    }
    w.deleteJob(job.id);
  });

  it("файл cookies.txt уходит во все фазы и приоритетнее браузера", async () => {
    process.env.FAKE_YTDLP_LOG = logFile;
    fs.writeFileSync(logFile, "");
    const w = createWorker({
      downloadsDir: () => tmpDir,
      cookiesFromBrowser: () => "chrome",
      cookiesFile: () => "/tmp/cookies.txt",
    });
    const job = w.createJob(makeInput());
    await w.probeMedia("https://example.com/watch?v=test");
    await waitUntil(
      () => w.listJobs().find((j) => j.id === job.id)?.status === "done",
      "задача завершилась",
    );

    const argLines = fs
      .readFileSync(logFile, "utf8")
      .split("\n")
      .filter((l) => l.startsWith("args:"));
    expect(argLines).toHaveLength(3);
    for (const line of argLines) {
      expect(line).toContain("--cookies /tmp/cookies.txt");
      expect(line).not.toContain("--cookies-from-browser");
    }
    w.deleteJob(job.id);
  });

  it("EJS: --remote-components ejs:github уходит во все фазы yt-dlp", async () => {
    process.env.FAKE_YTDLP_LOG = logFile;
    fs.writeFileSync(logFile, "");
    const w = createWorker({ downloadsDir: () => tmpDir });
    const job = w.createJob(makeInput());
    await w.probeMedia("https://example.com/watch?v=test");
    await waitUntil(
      () => w.listJobs().find((j) => j.id === job.id)?.status === "done",
      "задача завершилась",
    );

    const argLines = fs
      .readFileSync(logFile, "utf8")
      .split("\n")
      .filter((l) => l.startsWith("args:"));
    expect(argLines).toHaveLength(3);
    for (const line of argLines) {
      expect(line).toContain("--remote-components ejs:github");
    }
    w.deleteJob(job.id);
  });

  it("сбой n-челленджа (EJS) → challenge_failed с подсказкой обновить yt-dlp", async () => {
    process.env.FAKE_YTDLP_MODE = "challenge";
    const job = createJob(makeInput());
    await waitUntil(() => jobById(job.id)?.status === "error", "задача упала");

    const failed = jobById(job.id)!;
    expect(failed.error).toBe("challenge_failed");
    expect(failed.errorDetail).toContain("fetch-bins");
    expect(failed.errorDetail).toContain("The page needs to be reloaded");
    deleteJob(job.id);
  });

  it("botcheck на фазе заголовка → auth_required с подсказкой", async () => {
    process.env.FAKE_YTDLP_MODE = "botcheck";
    const job = createJob(makeInput());
    await waitUntil(() => jobById(job.id)?.status === "error", "задача упала");

    const failed = jobById(job.id)!;
    expect(failed.error).toBe("auth_required");
    expect(failed.errorDetail).toContain("требует подтвердить");
    expect(failed.errorDetail).toContain("cookies");
    deleteJob(job.id);
  });

  it("botcheck на фазе загрузки → auth_required", async () => {
    process.env.FAKE_YTDLP_MODE = "botcheck-dl";
    const job = createJob(makeInput());
    await waitUntil(() => jobById(job.id)?.status === "error", "задача упала");
    expect(jobById(job.id)?.error).toBe("auth_required");
    deleteJob(job.id);
  });

  it("HTTP 429 → rate_limited с подсказкой", async () => {
    process.env.FAKE_YTDLP_MODE = "ratelimit";
    const job = createJob(makeInput());
    await waitUntil(() => jobById(job.id)?.status === "error", "задача упала");

    const failed = jobById(job.id)!;
    expect(failed.error).toBe("rate_limited");
    expect(failed.errorDetail).toContain("429");
    deleteJob(job.id);
  });

  it("probe: botcheck → ошибка auth_required с подсказкой", async () => {
    process.env.FAKE_YTDLP_MODE = "botcheck";
    await expect(probeMedia("https://example.com/x")).rejects.toThrow(
      /требует подтвердить/,
    );
  });
});

describe("deleteJob", () => {
  it("удаляет задачу и скачанный файл", async () => {
    const job = createJob(makeInput());
    await waitUntil(
      () => jobById(job.id)?.status === "done",
      "задача завершилась",
    );
    const filePath = jobById(job.id)!.filePath!;
    expect(fs.existsSync(filePath)).toBe(true);

    deleteJob(job.id);
    expect(jobById(job.id)).toBeUndefined();
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it("удаляет мусор задачи `${jobId}.*` (в т.ч. .part)", async () => {
    const job = createJob(makeInput());
    await waitUntil(
      () => jobById(job.id)?.status === "done",
      "задача завершилась",
    );
    // мусор от yt-dlp рядом с итоговым файлом
    const leftover = path.join(tmpDir, `${job.id}.mp4.part`);
    fs.writeFileSync(leftover, "PARTIAL");

    deleteJob(job.id);

    expect(fs.existsSync(leftover)).toBe(false);
    expect(jobFiles(job.id)).toEqual([]);
  });

  it("публикует событие deleted", async () => {
    const { jobEvents } = await import("../src/main/downloader/events");
    const deleted: string[] = [];
    const onDeleted = (id: string) => deleted.push(id);
    jobEvents.on("deleted", onDeleted);

    const job = createJob(makeInput());
    await waitUntil(
      () => jobById(job.id)?.status === "done",
      "задача завершилась",
    );
    deleteJob(job.id);
    jobEvents.off("deleted", onDeleted);

    expect(deleted).toEqual([job.id]);
  });
});

describe("персист истории задач (worker)", () => {
  /** Задача для записи в jobs.json как есть (без выполнения). */
  function persistedJob(status: Job["status"], over: Partial<Job> = {}): Job {
    return {
      id: crypto.randomUUID(),
      url: "https://example.com/watch?v=test",
      status,
      title: null,
      playlist: null,
      progress: status === "processing" ? 42 : 0,
      speed: status === "processing" ? "1,2MiB/s" : null,
      audioOnly: false,
      videoQuality: "max",
      videoHeight: null,
      audioQuality: "high",
      error: null,
      errorDetail: null,
      filePath: null,
      fileName: null,
      fileSize: null,
      createdAt: Math.floor(Date.now() / 1000),
      ...over,
    };
  }

  it("после перезапуска processing и pending доезжают до done", async () => {
    const jobsFile = path.join(tmpDir, "jobs.json");
    const jProcessing = persistedJob("processing");
    const jPending = persistedJob("pending");
    fs.writeFileSync(
      jobsFile,
      JSON.stringify({ version: 1, jobs: [jProcessing, jPending] }),
    );

    // «перезапуск приложения»: новый воркер с тем же хранилищем
    const w = createWorker({
      downloadsDir: () => tmpDir,
      storage: createFileJobStorage(jobsFile),
    });

    // очередь подхватила восстановленные задачи и доехала до конца
    await waitUntil(
      () => w.listJobs().every((j) => j.status === "done"),
      "восстановленные задачи завершились",
    );

    const jobs = w.listJobs();
    expect(jobs).toHaveLength(2);
    for (const j of jobs) {
      expect(fs.existsSync(j.filePath!)).toBe(true);
    }
    // одинаковые заголовки — коллизия имён с суффиксом
    expect(jobs.map((j) => j.fileName).sort()).toEqual([
      "Fake Video (2).mp4",
      "Fake Video.mp4",
    ]);

    // история дописана в файл (задачи done с путями к файлам)
    const saved = JSON.parse(fs.readFileSync(jobsFile, "utf8"));
    expect(saved.version).toBe(1);
    expect(saved.jobs.every((j: Job) => j.status === "done")).toBe(true);

    fs.rmSync(jobsFile, { force: true });
  });

  it("done с пропавшим файлом восстанавливается как file_missing", () => {
    const jobsFile = path.join(tmpDir, "jobs-missing.json");
    fs.writeFileSync(
      jobsFile,
      JSON.stringify({
        version: 1,
        jobs: [
          persistedJob("done", {
            progress: 100,
            filePath: path.join(tmpDir, "deleted.mp4"),
            fileName: "deleted.mp4",
          }),
        ],
      }),
    );

    const w = createWorker({
      downloadsDir: () => tmpDir,
      storage: createFileJobStorage(jobsFile),
    });

    const [restored] = w.listJobs();
    expect(restored.status).toBe("error");
    expect(restored.error).toBe("file_missing");

    fs.rmSync(jobsFile, { force: true });
  });
});

describe("плейлисты: probeMedia и createJobs", () => {
  it("ссылка на плейлист → PlaylistProbeResult с отфильтрованным составом", async () => {
    process.env.FAKE_YTDLP_MODE = "playlist";
    const result = await probeMedia("https://example.com/playlist?list=PL1");
    expect(result.kind).toBe("playlist");
    if (result.kind !== "playlist") throw new Error("ожидался плейлист");
    expect(result.title).toBe("Fake Playlist");
    // дубль id и запись без URL отфильтрованы
    expect(result.entries.map((e) => e.title)).toEqual([
      "Fake Video 1",
      "Fake Video 2",
    ]);
    expect(result.entries[0].url).toBe(
      "https://www.youtube.com/watch?v=fake0000001",
    );
    expect(result.totalDuration).toBe(300);
    expect(result.hasSingleVideo).toBe(false);
  });

  it("watch?v=…&list=… → плейлист с hasSingleVideo", async () => {
    process.env.FAKE_YTDLP_MODE = "playlist";
    const result = await probeMedia(
      "https://www.youtube.com/watch?v=fake0000001&list=PL1",
    );
    expect(result.kind).toBe("playlist");
    if (result.kind !== "playlist") throw new Error("ожидался плейлист");
    expect(result.hasSingleVideo).toBe(true);
  });

  it("forceVideo → одиночное видео даже для ссылки с list=", async () => {
    process.env.FAKE_YTDLP_MODE = "playlist";
    const result = await probeMedia(
      "https://www.youtube.com/watch?v=fake0000001&list=PL1",
      { forceVideo: true },
    );
    expect(result.kind).toBe("video");
  });

  it("flat-проба вернула видео → обычная проба видео", async () => {
    process.env.FAKE_YTDLP_MODE = "playlist-video";
    const result = await probeMedia("https://example.com/playlist?list=PL1");
    expect(result.kind).toBe("video");
    if (result.kind !== "video") throw new Error("ожидалась проба видео");
    expect(result.title).toBe("Fake Video");
  });

  it("createJobs: группа, порядок, дедуп; фаза названия пропускается; файлы в подпапке", async () => {
    process.env.FAKE_YTDLP_MODE = "ok";
    process.env.FAKE_YTDLP_LOG = logFile;
    fs.writeFileSync(logFile, "");

    const jobs = createJobs({
      playlistTitle: "Мой плейлист",
      entries: [
        { url: "https://example.com/v1", title: "Ролик 1", duration: 10 },
        { url: "https://example.com/v2", title: "Ролик 2", duration: 20 },
        { url: "https://example.com/v1", title: "Дубль", duration: 10 },
      ],
      audioOnly: false,
      videoQuality: "max",
      videoHeight: null,
      audioQuality: "high",
    });

    // дубль URL не создаёт третью задачу; total — по созданным
    expect(jobs).toHaveLength(2);
    expect(jobs[0].playlist).toEqual({
      id: jobs[0].playlist!.id,
      title: "Мой плейлист",
      index: 1,
      total: 2,
    });
    expect(jobs[1].playlist!.index).toBe(2);
    expect(jobs[1].playlist!.id).toBe(jobs[0].playlist!.id);
    expect(jobs[0].title).toBe("Ролик 1");

    await waitUntil(
      () => jobs.every((j) => jobById(j.id)?.status === "done"),
      "задачи плейлиста завершились",
    );

    // фаза заголовка пропущена — только запуски загрузки
    const titlePhases = fs
      .readFileSync(logFile, "utf8")
      .split("\n")
      .filter((l) => l.startsWith("title:"));
    expect(titlePhases).toHaveLength(0);

    // файлы: «Мой плейлист/01 - Ролик 1.mp4», «Мой плейлист/02 - Ролик 2.mp4»
    const done0 = jobById(jobs[0].id)!;
    expect(done0.filePath).toBe(
      path.join(tmpDir, "Мой плейлист", "01 - Ролик 1.mp4"),
    );
    expect(fs.existsSync(done0.filePath!)).toBe(true);
    const done1 = jobById(jobs[1].id)!;
    expect(done1.filePath).toBe(
      path.join(tmpDir, "Мой плейлист", "02 - Ролик 2.mp4"),
    );

    deleteJob(jobs[0].id);
    deleteJob(jobs[1].id);
  });

  it("groupFinished: одно событие после завершения всех задач группы", async () => {
    process.env.FAKE_YTDLP_MODE = "ok";
    const { jobEvents } = await import("../src/main/downloader/events");
    const summaries: Array<{ done: number; total: number }> = [];
    const onGroup = (s: { done: number; total: number }) => summaries.push(s);
    jobEvents.on("groupFinished", onGroup);

    const jobs = createJobs({
      playlistTitle: "Группа",
      entries: [
        { url: "https://example.com/g1", title: "G1", duration: null },
        { url: "https://example.com/g2", title: "G2", duration: null },
      ],
      audioOnly: false,
      videoQuality: "max",
      videoHeight: null,
      audioQuality: "high",
    });
    await waitUntil(
      () => jobs.every((j) => jobById(j.id)?.status === "done"),
      "задачи группы завершились",
    );
    jobEvents.off("groupFinished", onGroup);

    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({ done: 2, total: 2 });

    deleteJob(jobs[0].id);
    deleteJob(jobs[1].id);
  });
});
