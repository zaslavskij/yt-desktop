import { describe, it, expect } from "vitest";
import {
  removeJobFiles,
  pickDownloadedFile,
  sanitizeFileName,
} from "../src/main/files";
import fs from "fs";
import path from "path";
import os from "os";

describe("pickDownloadedFile", () => {
  it("предпочитает mp4", () => {
    expect(pickDownloadedFile(["abc.part", "abc.mp4", "abc.mp3"])).toBe(
      "abc.mp4",
    );
  });

  it("mp3 если нет mp4", () => {
    expect(pickDownloadedFile(["abc.webm", "abc.mp3"])).toBe("abc.mp3");
  });

  it("первый файл если нет mp4/mp3", () => {
    expect(pickDownloadedFile(["abc.mkv"])).toBe("abc.mkv");
  });

  it("undefined для пустого массива", () => {
    expect(pickDownloadedFile([])).toBeUndefined();
  });
});

describe("sanitizeFileName", () => {
  it("заменяет слэши", () => {
    expect(sanitizeFileName("a/b\\c")).toBe("a_b_c");
  });

  it("не трогает безопасные имена", () => {
    expect(sanitizeFileName("hello-world")).toBe("hello-world");
  });
});

describe("removeJobFiles", () => {
  it("удаляет файлы задачи из каталога", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-test-"));
    const jobId = "test-job-123";
    fs.writeFileSync(path.join(dir, `${jobId}.mp4`), "data");
    fs.writeFileSync(path.join(dir, `${jobId}.mp4.part`), "data");
    fs.writeFileSync(path.join(dir, "other-file.txt"), "keep");

    removeJobFiles(dir, jobId);

    const remaining = fs.readdirSync(dir);
    expect(remaining).toEqual(["other-file.txt"]);

    fs.rmSync(dir, { recursive: true });
  });

  it("не падает на несуществующем каталоге", () => {
    expect(() => removeJobFiles("/nonexistent/path", "job-1")).not.toThrow();
  });
});
