/**
 * Тесты файлового хранилища истории задач (jobs.json):
 * round-trip, атомарность записи, устойчивость к битым данным.
 */
import { describe, it, expect, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createFileJobStorage } from "../src/main/downloader/jobStorage";
import type { Job } from "../src/shared/types";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-desktop-jobs-"));
const filePath = path.join(tmpDir, "jobs.json");

function makeJob(over: Partial<Job> = {}): Job {
  return {
    id: crypto.randomUUID(),
    url: "https://example.com/watch?v=test",
    status: "pending",
    title: null,
    playlist: null,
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
    createdAt: Math.floor(Date.now() / 1000),
    ...over,
  };
}

afterEach(() => {
  fs.rmSync(filePath, { force: true });
  fs.rmSync(`${filePath}.tmp`, { force: true });
});

describe("jobStorage", () => {
  it("отсутствующий файл → пустая история", () => {
    expect(createFileJobStorage(filePath).load()).toEqual([]);
  });

  it("round-trip: save → load возвращает те же задачи", () => {
    const storage = createFileJobStorage(filePath);
    const jobs = [makeJob(), makeJob({ status: "done", progress: 100 })];
    storage.save(jobs);
    expect(storage.load()).toEqual(jobs);
  });

  it("запись атомарная: .tmp-файл не остаётся", () => {
    const storage = createFileJobStorage(filePath);
    storage.save([makeJob()]);
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.existsSync(`${filePath}.tmp`)).toBe(false);
  });

  it("битый JSON → [] без исключений", () => {
    fs.writeFileSync(filePath, "{ это не json");
    expect(createFileJobStorage(filePath).load()).toEqual([]);
  });

  it("конверт чужой структуры → []", () => {
    fs.writeFileSync(filePath, JSON.stringify({ hello: "world" }));
    expect(createFileJobStorage(filePath).load()).toEqual([]);
  });

  it("битая запись не топит валидные: salvage по одной", () => {
    const good = makeJob();
    fs.writeFileSync(
      filePath,
      JSON.stringify({ version: 1, jobs: [{ id: "broken" }, good] }),
    );
    expect(createFileJobStorage(filePath).load()).toEqual([good]);
  });

  it("конверт без version → записи извлекаются (salvage)", () => {
    const good = makeJob();
    fs.writeFileSync(filePath, JSON.stringify({ jobs: [good] }));
    expect(createFileJobStorage(filePath).load()).toEqual([good]);
  });

  it("легаси-качество нормализуется (best→max, 1080p→medium, 720p→min)", () => {
    const legacy = (videoQuality: string): Job =>
      ({ ...makeJob(), videoQuality }) as unknown as Job;
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        version: 1,
        jobs: [legacy("best"), legacy("1080p"), legacy("720p")],
      }),
    );
    const jobs = createFileJobStorage(filePath).load();
    expect(jobs.map((j) => j.videoQuality)).toEqual(["max", "medium", "min"]);
  });

  it("легаси-запись без playlist читается как одиночная задача", () => {
    const legacy: Record<string, unknown> = { ...makeJob() };
    delete legacy.playlist;
    fs.writeFileSync(filePath, JSON.stringify({ version: 1, jobs: [legacy] }));
    const jobs = createFileJobStorage(filePath).load();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].playlist).toBe(null);
  });
});
