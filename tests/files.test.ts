import { describe, it, expect } from "vitest";
import {
  removeJobFiles,
  pickDownloadedFile,
  sanitizeFileName,
  renameDownloadedFile,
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

  it("заменяет запрещённые символы путей", () => {
    expect(sanitizeFileName('a:b*c?d"e<f>g|h')).toBe("a_b_c_d_e_f_g_h");
  });

  it("убирает управляющие символы, схлопывает пробелы и ведущие точки", () => {
    expect(sanitizeFileName("  .hidden\u0007name  ")).toBe("hiddenname");
  });

  it("пустое имя → «video», длина ограничена 200 символами", () => {
    expect(sanitizeFileName("...")).toBe("video");
    expect(sanitizeFileName("x".repeat(500))).toHaveLength(200);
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

describe("renameDownloadedFile", () => {
  it("переименовывает файл по заголовку и возвращает итоговый путь", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-test-"));
    fs.writeFileSync(path.join(dir, "job-1.mp4"), "data");

    const result = renameDownloadedFile(dir, "job-1.mp4", "Моё видео");

    expect(result).toBe(path.join(dir, "Моё видео.mp4"));
    expect(fs.existsSync(result)).toBe(true);
    fs.rmSync(dir, { recursive: true });
  });

  it("санитизирует имя (запрещённые символы)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-test-"));
    fs.writeFileSync(path.join(dir, "job-1.mp4"), "data");

    const result = renameDownloadedFile(dir, "job-1.mp4", "a/b:c");

    expect(result).toBe(path.join(dir, "a_b_c.mp4"));
    fs.rmSync(dir, { recursive: true });
  });

  it("коллизия: добавляет суффикс « (2)», « (3)»", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-test-"));
    fs.writeFileSync(path.join(dir, "Video.mp4"), "1");
    fs.writeFileSync(path.join(dir, "Video (2).mp4"), "2");
    fs.writeFileSync(path.join(dir, "job-2.mp4"), "3");

    const result = renameDownloadedFile(dir, "job-2.mp4", "Video");

    expect(result).toBe(path.join(dir, "Video (3).mp4"));
    fs.rmSync(dir, { recursive: true });
  });

  it("плейлист: подпапка + префикс индекса «03 - »", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-test-"));
    fs.writeFileSync(path.join(dir, "job-1.mp4"), "data");

    const result = renameDownloadedFile(dir, "job-1.mp4", "Заголовок", {
      indexPrefix: 3,
      subfolder: "Мой плейлист",
    });

    expect(result).toBe(path.join(dir, "Мой плейлист", "03 - Заголовок.mp4"));
    expect(fs.existsSync(result)).toBe(true);
    fs.rmSync(dir, { recursive: true });
  });

  it("плейлист: коллизия внутри подпапки получает суффикс, санитизация имени", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-test-"));
    fs.mkdirSync(path.join(dir, "a_b"));
    fs.writeFileSync(path.join(dir, "a_b", "01 - Video.mp4"), "1");
    fs.writeFileSync(path.join(dir, "job-1.mp4"), "2");

    const result = renameDownloadedFile(dir, "job-1.mp4", "Video", {
      indexPrefix: 1,
      subfolder: "a/b",
    });

    expect(result).toBe(path.join(dir, "a_b", "01 - Video (2).mp4"));
    fs.rmSync(dir, { recursive: true });
  });

  it("без indexPrefix/subfolder — обычное имя в корне (легаси-поведение)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-test-"));
    fs.writeFileSync(path.join(dir, "job-1.mp4"), "data");

    const result = renameDownloadedFile(dir, "job-1.mp4", "Video", {
      indexPrefix: null,
      subfolder: null,
    });

    expect(result).toBe(path.join(dir, "Video.mp4"));
    fs.rmSync(dir, { recursive: true });
  });

  it("не падает, если файла нет — возвращает исходный путь", () => {
    const result = renameDownloadedFile(
      "/nonexistent/dir",
      "job-1.mp4",
      "Video",
    );
    expect(result).toBe(path.join("/nonexistent/dir", "job-1.mp4"));
  });
});
