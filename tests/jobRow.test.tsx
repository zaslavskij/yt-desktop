/**
 * Компонентный тест строки задачи (renderer): отображение ошибки
 * и копирование текста ошибки в буфер обмена.
 */
// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { JobRow } from "@/components/JobRow";
import { useSettingsStore } from "@/stores/settings";
import type { AppSettings, Job } from "@shared/types";

const { copyMock } = vi.hoisted(() => ({ copyMock: vi.fn() }));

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

const DETAIL =
  'ERROR: could not find chrome cookies database in "/Users/paul/Library/Application Support/Google/Chrome"';

function makeJob(over: Partial<Job> = {}): Job {
  return {
    id: "j1",
    url: "https://youtube.com/watch?v=test",
    status: "error",
    title: "Тестовое видео",
    progress: 0,
    speed: null,
    audioOnly: false,
    videoQuality: "max",
    videoHeight: null,
    audioQuality: "high",
    error: "cookies_failed",
    errorDetail: DETAIL,
    filePath: null,
    fileName: null,
    fileSize: null,
    playlist: null,
    createdAt: 1700000000,
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  copyMock.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: copyMock },
    configurable: true,
  });
  useSettingsStore.setState({ ...SETTINGS, loaded: true });
});

afterEach(cleanup);

describe("JobRow", () => {
  it("ошибка: ярлык и деталь отображаются", () => {
    render(
      <JobRow
        job={makeJob()}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
        onReveal={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText(/Не удалось прочитать cookies/)).toBeTruthy();
    expect(screen.getByText(/could not find chrome cookies/)).toBeTruthy();
  });

  it("кнопка копирования кладёт точный текст в буфер", async () => {
    render(
      <JobRow
        job={makeJob()}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
        onReveal={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Скопировать ошибку" }));
    await waitFor(() => expect(copyMock).toHaveBeenCalledTimes(1));
    expect(copyMock).toHaveBeenCalledWith(
      `Не удалось прочитать cookies — ${DETAIL}`,
    );
    const status = await screen.findByRole("status");
    expect(status.textContent).toBe("Скопировано");
  });

  it("без детали копируется только ярлык ошибки", async () => {
    render(
      <JobRow
        job={makeJob({ errorDetail: null })}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
        onReveal={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Скопировать ошибку" }));
    await waitFor(() => expect(copyMock).toHaveBeenCalledTimes(1));
    expect(copyMock).toHaveBeenCalledWith("Не удалось прочитать cookies");
  });
});
