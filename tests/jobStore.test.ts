/**
 * Тесты репозитория задач: персист (дебаунс прогресса, немедленные статусы),
 * восстановление истории (prepareRestoredJob), работа без хранилища.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { JobStore, prepareRestoredJob } from "../src/main/downloader/jobStore";
import { jobEvents } from "../src/main/downloader/events";
import type { JobStorage } from "../src/main/downloader/jobStorage";
import type { CreateJobInput, Job } from "../src/shared/types";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-desktop-jobstore-"));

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

function makeJob(over: Partial<Job> = {}): Job {
  return {
    id: crypto.randomUUID(),
    url: "https://example.com/watch?v=test",
    status: "pending",
    title: null,
    progress: 0,
    speed: null,
    audioOnly: false,
    videoQuality: "max",
    videoHeight: null,
    audioQuality: "high",
    error: null,
    errorDetail: null,
    filePath: null,
    fileName: null,
    fileSize: null,
    playlist: null,
    createdAt: Math.floor(Date.now() / 1000),
    ...over,
  };
}

/** Фейковое хранилище: пишет снимки в массив для ассертов. */
function spyStorage(initial: Job[] = []): {
  storage: JobStorage;
  saved: Job[][];
} {
  const saved: Job[][] = [];
  return {
    saved,
    storage: {
      load: () => initial,
      save: (jobs) => saved.push(jobs.map((j) => ({ ...j }))),
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("JobStore: персист", () => {
  it("create/remove пишут снимок немедленно", () => {
    const spy = spyStorage();
    const store = new JobStore(spy.storage);
    const job = store.create(makeInput());
    expect(spy.saved).toHaveLength(1);
    expect(spy.saved[0]).toHaveLength(1);

    store.remove(job.id);
    expect(spy.saved).toHaveLength(2);
    expect(spy.saved[1]).toEqual([]);
  });

  it("прогресс пишется с дебаунсом, статус — немедленно", () => {
    vi.useFakeTimers();
    const spy = spyStorage();
    const store = new JobStore(spy.storage);
    const job = store.create(makeInput());

    store.update(job.id, { progress: 40, speed: "1MiB/s" });
    store.update(job.id, { progress: 80, speed: "2MiB/s" });
    expect(spy.saved).toHaveLength(1); // ещё не записано

    vi.advanceTimersByTime(500);
    expect(spy.saved).toHaveLength(2);
    expect(spy.saved[1][0].progress).toBe(80); // последний снимок побеждает

    store.update(job.id, { status: "done", progress: 100, speed: null });
    expect(spy.saved).toHaveLength(3); // немедленно
  });

  it("flush дописывает отложенный прогресс и не пишет без изменений", () => {
    vi.useFakeTimers();
    const spy = spyStorage();
    const store = new JobStore(spy.storage);
    const job = store.create(makeInput());
    store.update(job.id, { progress: 10 });

    store.flush();
    expect(spy.saved).toHaveLength(2);
    expect(spy.saved[1][0].progress).toBe(10);

    store.flush();
    expect(spy.saved).toHaveLength(2); // нечего дописывать
  });

  it("ошибка сохранения не блокирует работу", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new JobStore({
      load: () => [],
      save: () => {
        throw new Error("disk full");
      },
    });
    expect(() => store.create(makeInput())).not.toThrow();
    vi.restoreAllMocks();
  });

  it("без хранилища операции работают (только память)", () => {
    const store = new JobStore();
    const job = store.create(makeInput());
    store.update(job.id, { progress: 5 });
    store.flush();
    store.remove(job.id);
    expect(store.list()).toEqual([]);
  });
});

describe("JobStore: восстановление истории", () => {
  it("processing → pending, прогресс обнулён (авто-продолжение)", () => {
    const store = new JobStore();
    const job = makeJob({
      status: "processing",
      progress: 42,
      speed: "1MiB/s",
    });
    store.restore([job]);

    const restored = store.get(job.id)!;
    expect(restored.status).toBe("pending");
    expect(restored.progress).toBe(0);
    expect(restored.speed).toBeNull();
    // исходный объект из истории не мутируется
    expect(job.status).toBe("processing");
  });

  it("done с пропавшим файлом → error/file_missing", () => {
    const store = new JobStore();
    store.restore([
      makeJob({
        status: "done",
        progress: 100,
        filePath: path.join(tmpDir, "nope.mp4"),
      }),
    ]);

    const [restored] = store.list();
    expect(restored.status).toBe("error");
    expect(restored.error).toBe("file_missing");
    expect(restored.errorDetail).toBeTruthy();
  });

  it("done с существующим файлом остаётся done", () => {
    const filePath = path.join(tmpDir, "exists.mp4");
    fs.writeFileSync(filePath, "VIDEO");

    const store = new JobStore();
    store.restore([makeJob({ status: "done", progress: 100, filePath })]);
    expect(store.list()[0].status).toBe("done");

    fs.rmSync(filePath);
  });

  it("cancelled и error не трогаются", () => {
    const cancelled = makeJob({ status: "cancelled", progress: 10 });
    const failed = makeJob({ status: "error", error: "download_failed" });
    const store = new JobStore();
    store.restore([cancelled, failed]);

    const jobs = store.list();
    expect(jobs[0].status).toBe("cancelled");
    expect(jobs[1]).toEqual(failed);
  });

  it("restore не публикует события jobEvents", () => {
    const events: string[] = [];
    const onUpdated = () => events.push("updated");
    const onDeleted = () => events.push("deleted");
    jobEvents.on("updated", onUpdated);
    jobEvents.on("deleted", onDeleted);

    const store = new JobStore();
    store.restore([makeJob()]);

    jobEvents.off("updated", onUpdated);
    jobEvents.off("deleted", onDeleted);
    expect(events).toEqual([]);
  });

  it("prepareRestoredJob — чистая функция (детерминирована, не мутирует)", () => {
    const job = makeJob({ status: "processing", progress: 50, speed: "x" });
    const a = prepareRestoredJob(job);
    const b = prepareRestoredJob(job);
    expect(a).toEqual(b);
    expect(a).not.toBe(job);
    expect(job.progress).toBe(50);
  });
});
