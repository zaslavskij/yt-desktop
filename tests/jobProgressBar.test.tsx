/**
 * Компонентный тест полосы прогресса (renderer):
 * ARIA-атрибуты progressbar и live-статус очереди.
 */
// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { JobProgressBar } from "@/components/JobProgressBar";
import { useSettingsStore } from "@/stores/settings";
import type { AppSettings, Job } from "@shared/types";

vi.mock("@/lib/ipc", () => ({
  ipc: {},
}));

const SETTINGS: AppSettings = {
  downloadsDir: "/tmp",
  videoQuality: "max",
  audioQuality: "high",
  audioOnly: false,
  theme: "system",
  language: "ru",
  cookiesFromBrowser: null,
  cookiesFile: null,
};

function makeJob(over: Partial<Job> = {}): Job {
  return {
    id: "j1",
    url: "https://youtube.com/watch?v=test",
    status: "processing",
    title: "Тестовое видео",
    progress: 65,
    speed: null,
    audioOnly: false,
    videoQuality: "max",
    videoHeight: 1080,
    audioQuality: "high",
    error: null,
    errorDetail: null,
    filePath: null,
    fileName: null,
    fileSize: null,
    playlist: null,
    createdAt: 1700000000,
    ...over,
  };
}

beforeEach(() => {
  useSettingsStore.setState({ ...SETTINGS, loaded: true });
});

afterEach(cleanup);

describe("JobProgressBar", () => {
  it("processing: role=progressbar с aria-значениями", () => {
    render(
      <JobProgressBar
        job={makeJob({ status: "processing", progress: 65, speed: "1.2 МБ/с" })}
      />,
    );
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("65");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(bar.getAttribute("aria-valuetext")).toBe("65%");
    expect(bar.getAttribute("aria-label")).toBe("Загрузка: Тестовое видео");
    expect(screen.getByText("65%")).toBeTruthy();
    expect(screen.getByText("1.2 МБ/с")).toBeTruthy();
  });

  it("processing на 100%: статус «Обработка…» в valuetext", () => {
    render(<JobProgressBar job={makeJob({ progress: 100 })} />);
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuetext")).toBe("Обработка…");
  });

  it("pending: статус «В очереди» в live-region, полосы прогресса нет", () => {
    render(
      <JobProgressBar job={makeJob({ status: "pending", progress: 0 })} />,
    );
    expect(screen.getByRole("status").textContent).toBe("В очереди");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});
