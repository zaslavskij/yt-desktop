/**
 * Компонентный smoke-тест переключателя темы (renderer).
 * jsdom включается директивой; ipc мокается целиком — setTheme ходит
 * в main через window.api (settings:set → nativeTheme.themeSource).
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
import { ThemeToggle } from "@/components/ThemeToggle";
import { useSettingsStore } from "@/stores/settings";
import type { AppSettings } from "@shared/types";

const { settingsSetMock } = vi.hoisted(() => ({
  settingsSetMock: vi.fn(),
}));

vi.mock("@/lib/ipc", () => ({
  ipc: {
    settings: {
      get: vi.fn(),
      set: (patch: Partial<AppSettings>) => settingsSetMock(patch),
    },
  },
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

beforeEach(() => {
  vi.clearAllMocks();
  settingsSetMock.mockImplementation(async (patch: Partial<AppSettings>) => ({
    ...SETTINGS,
    ...patch,
  }));
  useSettingsStore.setState({ ...SETTINGS, loaded: true });
});

afterEach(cleanup);

describe("ThemeToggle", () => {
  it("три сегмента слева направо: системная → светлая → тёмная", () => {
    render(<ThemeToggle />);
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.getAttribute("aria-label"))).toEqual([
      "Системная",
      "Светлая",
      "Тёмная",
    ]);
  });

  it("выбранная тема отмечена aria-checked", () => {
    useSettingsStore.setState({ theme: "light" });
    render(<ThemeToggle />);
    expect(
      screen
        .getByRole("radio", { name: "Светлая" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      screen
        .getByRole("radio", { name: "Тёмная" })
        .getAttribute("aria-checked"),
    ).toBe("false");
  });

  it("клик по сегменту ставит тему и персистит её через settings:set", async () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("radio", { name: "Тёмная" }));
    await waitFor(() =>
      expect(settingsSetMock).toHaveBeenCalledWith({ theme: "dark" }),
    );
    await waitFor(() =>
      expect(
        screen
          .getByRole("radio", { name: "Тёмная" })
          .getAttribute("aria-checked"),
      ).toBe("true"),
    );
  });

  it("группа сегментов имеет общий label из каталога i18n", () => {
    render(<ThemeToggle />);
    expect(
      screen.getByRole("radiogroup", { name: "Тема интерфейса" }),
    ).toBeTruthy();
  });

  it("подпись «Тема» над переключателем", () => {
    render(<ThemeToggle />);
    expect(screen.getByText("Тема")).toBeTruthy();
  });
});
