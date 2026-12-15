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

const { settingsSetMock, cookiesCheckMock, pickFileMock, openHelpMock } =
  vi.hoisted(() => ({
    settingsSetMock: vi.fn(),
    cookiesCheckMock: vi.fn(),
    pickFileMock: vi.fn(),
    openHelpMock: vi.fn(),
  }));

vi.mock("@/lib/ipc", () => ({
  ipc: {
    settings: {
      get: vi.fn(),
      set: (patch: Partial<AppSettings>) => settingsSetMock(patch),
    },
    cookies: {
      check: (browser: string) => cookiesCheckMock(browser),
    },
    files: {
      pickFile: () => pickFileMock(),
    },
    app: {
      openHelp: () => openHelpMock(),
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
  cookiesCheckMock.mockResolvedValue("ok");
  pickFileMock.mockResolvedValue(null);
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

  it("выбор браузера персистится через settings:set (сбрасывая файл)", async () => {
    render(<CookiesSelect />);
    fireEvent.change(screen.getByLabelText("Cookies YouTube"), {
      target: { value: "safari" },
    });
    await waitFor(() =>
      expect(settingsSetMock).toHaveBeenCalledWith({
        cookiesFromBrowser: "safari",
        cookiesFile: null,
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
    // hover живёт на контейнере (иконка + тултип), чтобы тултип был достижим
    fireEvent.mouseEnter(icon.parentElement!);
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toContain("Cookies читаются из вашего браузера");
    expect(tip.textContent).toContain("Keychain");
    expect(tip.textContent).toContain("Яндекс.Браузера");
  });

  it("ссылка «Проблемы с cookies?» в тултипе открывает инструкцию (app:openHelp)", () => {
    render(<CookiesSelect />);
    const icon = screen.getByRole("button", { name: "О cookies YouTube" });
    fireEvent.mouseEnter(icon.parentElement!);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Проблемы с cookies? Открыть инструкцию",
      }),
    );
    expect(openHelpMock).toHaveBeenCalled();
  });

  it("описание не дублируется на странице (только в тултипе)", () => {
    useSettingsStore.setState({ cookiesFromBrowser: "chrome" });
    render(<CookiesSelect />);
    expect(
      screen.queryByText(/Cookies читаются из вашего браузера/),
    ).toBeNull();
  });

  it("выбор файла cookies.txt персистится и сбрасывает браузер", async () => {
    useSettingsStore.setState({ cookiesFromBrowser: "chrome" });
    pickFileMock.mockResolvedValue("/Users/u/Downloads/cookies.txt");
    render(<CookiesSelect />);
    fireEvent.click(screen.getByRole("button", { name: "Выбрать файл…" }));
    await waitFor(() =>
      expect(settingsSetMock).toHaveBeenCalledWith({
        cookiesFile: "/Users/u/Downloads/cookies.txt",
        cookiesFromBrowser: null,
      }),
    );
    expect(useSettingsStore.getState().cookiesFile).toBe(
      "/Users/u/Downloads/cookies.txt",
    );
    expect(useSettingsStore.getState().cookiesFromBrowser).toBeNull();
    // показано имя файла и кнопка сброса
    expect(screen.getByText("cookies.txt")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Убрать файл" })).toBeTruthy();
  });

  it("«Убрать файл» сбрасывает cookiesFile", async () => {
    useSettingsStore.setState({ cookiesFile: "/x/cookies.txt" });
    render(<CookiesSelect />);
    fireEvent.click(screen.getByRole("button", { name: "Убрать файл" }));
    await waitFor(() =>
      expect(settingsSetMock).toHaveBeenCalledWith({ cookiesFile: null }),
    );
    expect(useSettingsStore.getState().cookiesFile).toBeNull();
    expect(screen.getByRole("button", { name: "Выбрать файл…" })).toBeTruthy();
  });

  it("preflight: нет доступа к данным браузера → тост с подсказкой Full Disk Access", async () => {
    cookiesCheckMock.mockResolvedValue("no_access");
    render(<CookiesSelect />);
    fireEvent.change(screen.getByLabelText("Cookies YouTube"), {
      target: { value: "chrome" },
    });
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Full Disk Access",
      ),
    );
    // подсказка про «протухший» grant: тумблер включён, но запись от старой сборки
    expect(screen.getByRole("alert").textContent).toContain("старой сборке");
    expect(screen.getByRole("alert").textContent).toContain("«−»");
    expect(cookiesCheckMock).toHaveBeenCalledWith("chrome");
  });

  it("preflight: сохранённый браузер проверяется при старте (без смены в дропдауне)", async () => {
    cookiesCheckMock.mockResolvedValue("no_access");
    useSettingsStore.setState({ cookiesFromBrowser: "chrome" });
    render(<CookiesSelect />);
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Full Disk Access",
      ),
    );
    expect(cookiesCheckMock).toHaveBeenCalledWith("chrome");
  });

  it("тост не зацикливается: повторный рендер не перезапускает preflight", async () => {
    cookiesCheckMock.mockResolvedValue("no_access");
    useSettingsStore.setState({ cookiesFromBrowser: "chrome" });
    render(<CookiesSelect />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(cookiesCheckMock).toHaveBeenCalledTimes(1);
    // закрытие тоста рендерит компонент: раньше нестабильный checkAccess
    // перезапускал эффект — тост «вставал» бесконечно
    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    // даём отработать «хвостовым» эффектам: повторной проверки быть не должно
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(cookiesCheckMock).toHaveBeenCalledTimes(1);
  });

  it("preflight: браузер не найден → тост с подсказкой", async () => {
    cookiesCheckMock.mockResolvedValue("not_found");
    render(<CookiesSelect />);
    fireEvent.change(screen.getByLabelText("Cookies YouTube"), {
      target: { value: "firefox" },
    });
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("не найден"),
    );
  });
});
