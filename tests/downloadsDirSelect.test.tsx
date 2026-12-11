/**
 * Компонентный тест выбора папки загрузок (renderer).
 * jsdom включается директивой; ipc мокается целиком — выбор ходит
 * в main через window.api (files:pickDir → settings:set → settings.json).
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
import { DownloadsDirSelect } from "@/components/DownloadsDirSelect";
import { useSettingsStore } from "@/stores/settings";
import type { AppSettings } from "@shared/types";

const { settingsSetMock, pickDirMock } = vi.hoisted(() => ({
  settingsSetMock: vi.fn(),
  pickDirMock: vi.fn(),
}));

vi.mock("@/lib/ipc", () => ({
  ipc: {
    settings: {
      get: vi.fn(),
      set: (patch: Partial<AppSettings>) => settingsSetMock(patch),
    },
    files: {
      pickDir: () => pickDirMock(),
    },
  },
}));

const SETTINGS: AppSettings = {
  downloadsDir: "/Users/paul/Downloads",
  videoQuality: "max",
  audioQuality: "high",
  audioOnly: false,
  theme: "system",
  language: "ru",
  cookiesFromBrowser: null,
  cookiesFile: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  settingsSetMock.mockImplementation(async (patch: Partial<AppSettings>) => ({
    ...SETTINGS,
    ...patch,
  }));
  useSettingsStore.setState({ ...SETTINGS, loaded: true });
});

afterEach(cleanup);

describe("DownloadsDirSelect", () => {
  it("показывает имя папки, полный путь — в подсказке", () => {
    render(<DownloadsDirSelect />);
    expect(screen.getByText("Папка загрузок")).toBeTruthy();
    const dir = screen.getByText("Downloads");
    expect(dir.getAttribute("title")).toBe("/Users/paul/Downloads");
  });

  it("выбор папки персистится через settings:set", async () => {
    pickDirMock.mockResolvedValue("/Users/paul/Videos");
    render(<DownloadsDirSelect />);
    fireEvent.click(screen.getByRole("button", { name: "Изменить" }));
    await waitFor(() =>
      expect(settingsSetMock).toHaveBeenCalledWith({
        downloadsDir: "/Users/paul/Videos",
      }),
    );
    expect(useSettingsStore.getState().downloadsDir).toBe("/Users/paul/Videos");
  });

  it("отмена диалога не меняет настройку", async () => {
    pickDirMock.mockResolvedValue(null);
    render(<DownloadsDirSelect />);
    fireEvent.click(screen.getByRole("button", { name: "Изменить" }));
    await waitFor(() => expect(pickDirMock).toHaveBeenCalled());
    expect(settingsSetMock).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().downloadsDir).toBe(
      "/Users/paul/Downloads",
    );
  });
});
