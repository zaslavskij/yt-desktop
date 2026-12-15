/**
 * Компонентный тест действий над задачей (renderer):
 * двухшаговое удаление, повтор ошибавшейся задачи, отмена, reveal.
 */
// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { JobActions } from "@/components/JobActions";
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
    status: "done",
    title: "Тестовое видео",
    progress: 100,
    speed: null,
    audioOnly: false,
    videoQuality: "max",
    videoHeight: 1080,
    audioQuality: "high",
    error: null,
    errorDetail: null,
    filePath: "/tmp/Тестовое видео.mp4",
    fileName: "Тестовое видео.mp4",
    fileSize: 1000,
    playlist: null,
    createdAt: 1700000000,
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useSettingsStore.setState({ ...SETTINGS, loaded: true });
});

afterEach(cleanup);

describe("JobActions", () => {
  it("удаление двухшаговое: первый клик только подтверждает", () => {
    const onDelete = vi.fn();
    render(
      <JobActions
        job={makeJob()}
        onCancel={vi.fn()}
        onDelete={onDelete}
        onReveal={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));
    // Кнопка сменила подпись — удаление ещё не выполнено
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Точно удалить?" }));
    expect(onDelete).toHaveBeenCalledWith("j1");
  });

  it("ошибка: есть «Повторить», клик вызывает onRetry", () => {
    const onRetry = vi.fn();
    render(
      <JobActions
        job={makeJob({
          status: "error",
          error: "download_failed",
          filePath: null,
        })}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
        onReveal={vi.fn()}
        onRetry={onRetry}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("активная задача: «Отмена» вместо удаления", () => {
    const onCancel = vi.fn();
    render(
      <JobActions
        job={makeJob({ status: "processing", progress: 42, filePath: null })}
        onCancel={onCancel}
        onDelete={vi.fn()}
        onReveal={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Удалить" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    expect(onCancel).toHaveBeenCalledWith("j1");
  });

  it("done: «Показать в Finder» открывает файл", () => {
    const onReveal = vi.fn();
    render(
      <JobActions
        job={makeJob()}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
        onReveal={onReveal}
        onRetry={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Показать в Finder" }));
    expect(onReveal).toHaveBeenCalledWith("/tmp/Тестовое видео.mp4");
  });
});
