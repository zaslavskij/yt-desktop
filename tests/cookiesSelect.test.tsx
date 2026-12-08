/**
 * Компонентный smoke-тест выбора cookies-браузера (renderer).
 * jsdom включается директивой; ipc мокается целиком — выбор ходит
 * в main через window.api (settings:set → settings.json).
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
import { CookiesSelect } from "@/components/CookiesSelect";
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

describe("CookiesSelect", () => {
  it("опции: «Не использовать» и браузеры; выбрано «Не использовать»", () => {
    render(<CookiesSelect />);
    const select = screen.getByLabelText("Cookies YouTube");
    const values = Array.from((select as HTMLSelectElement).options).map(
      (o) => o.value,
    );
    expect(values[0]).toBe("");
    expect(values).toContain("chrome");
    expect(values).toContain("firefox");
    expect((select as HTMLSelectElement).value).toBe("");
  });

  it("выбор браузера персистится через settings:set", async () => {
    render(<CookiesSelect />);
    fireEvent.change(screen.getByLabelText("Cookies YouTube"), {
      target: { value: "safari" },
    });
    await waitFor(() =>
      expect(settingsSetMock).toHaveBeenCalledWith({
        cookiesFromBrowser: "safari",
      }),
    );
    expect(useSettingsStore.getState().cookiesFromBrowser).toBe("safari");
  });

  it("«Не использовать» сбрасывает настройку в null", async () => {
    useSettingsStore.setState({ cookiesFromBrowser: "chrome" });
    render(<CookiesSelect />);
    expect(
      (screen.getByLabelText("Cookies YouTube") as HTMLSelectElement).value,
    ).toBe("chrome");
    fireEvent.change(screen.getByLabelText("Cookies YouTube"), {
      target: { value: "" },
    });
    await waitFor(() =>
      expect(settingsSetMock).toHaveBeenCalledWith({
        cookiesFromBrowser: null,
      }),
    );
    expect(useSettingsStore.getState().cookiesFromBrowser).toBeNull();
  });

  it("описание cookies и Keychain-промпт — в тултипе иконки (hover и фокус)", () => {
    render(<CookiesSelect />);
    const icon = screen.getByRole("button", { name: "О cookies YouTube" });
    fireEvent.mouseEnter(icon);
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toContain("Cookies читаются из вашего браузера");
    expect(tip.textContent).toContain("Keychain");
  });

  it("описание не дублируется на странице (только в тултипе)", () => {
    useSettingsStore.setState({ cookiesFromBrowser: "chrome" });
    render(<CookiesSelect />);
    expect(
      screen.queryByText(/Cookies читаются из вашего браузера/),
    ).toBeNull();
  });
});
