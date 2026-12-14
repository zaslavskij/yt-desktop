/**
 * Тесты настроек (main-процесс): загрузка, персист, валидация.
 * electron мокается — app.getPath("userData") → tmp-каталог.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-desktop-settings-"));
const settingsFile = path.join(tmpDir, "settings.json");

/** Мок nativeTheme: фиксирует присвоенный themeSource для ассертов. */
const { nativeThemeMock, localeHolder } = vi.hoisted(() => ({
  nativeThemeMock: { themeSource: "system" as string },
  /** Системная локаль (app.getLocale) — меняется в тестах детекта языка. */
  localeHolder: { locale: "ru-RU" },
}));

vi.mock("electron", () => ({
  app: {
    getPath: () => tmpDir,
    getLocale: () => localeHolder.locale,
  },
  nativeTheme: nativeThemeMock,
}));

/** Свежий модуль настроек на каждый тест (сбрасывает in-memory состояние). */
async function freshSettings() {
  vi.resetModules();
  return await import("../src/main/settings");
}

afterEach(() => {
  fs.rmSync(settingsFile, { force: true });
  localeHolder.locale = "ru-RU";
});

describe("settings", () => {
  it("без файла — дефолты", async () => {
    const { loadSettings, getSettings } = await freshSettings();
    const s = loadSettings();
    expect(s).toEqual({
      downloadsDir: path.join(os.homedir(), "Downloads"),
      videoQuality: "max",
      audioQuality: "high",
      audioOnly: false,
      theme: "system",
      language: "ru",
      cookiesFromBrowser: null,
      cookiesFile: null,
    });
    expect(getSettings()).toEqual(s);
  });

  it("загружает настройки из settings.json", async () => {
    fs.writeFileSync(
      settingsFile,
      JSON.stringify({
        downloadsDir: "/tmp/videos",
        videoQuality: "min",
        audioQuality: "low",
        audioOnly: true,
        theme: "dark",
      }),
    );
    const { loadSettings } = await freshSettings();
    expect(loadSettings()).toEqual({
      downloadsDir: "/tmp/videos",
      videoQuality: "min",
      audioQuality: "low",
      audioOnly: true,
      theme: "dark",
      language: "ru",
      cookiesFromBrowser: null,
      cookiesFile: null,
    });
  });

  it("легаси-качество нормализуется (best → max)", async () => {
    fs.writeFileSync(settingsFile, JSON.stringify({ videoQuality: "best" }));
    const { loadSettings } = await freshSettings();
    expect(loadSettings().videoQuality).toBe("max");
  });

  it("битый JSON → дефолты", async () => {
    fs.writeFileSync(settingsFile, "{oops");
    const { loadSettings } = await freshSettings();
    expect(loadSettings().videoQuality).toBe("max");
  });

  it("updateSettings применяет патч и сохраняет в файл", async () => {
    const { loadSettings, updateSettings } = await freshSettings();
    loadSettings();
    const s = updateSettings({ downloadsDir: "/tmp/dl" });
    expect(s.downloadsDir).toBe("/tmp/dl");
    const raw = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    expect(raw.downloadsDir).toBe("/tmp/dl");
  });

  it("theme применяется к nativeTheme и сохраняется", async () => {
    const { loadSettings, updateSettings } = await freshSettings();
    loadSettings();
    expect(nativeThemeMock.themeSource).toBe("system");
    const s = updateSettings({ theme: "dark" });
    expect(s.theme).toBe("dark");
    expect(nativeThemeMock.themeSource).toBe("dark");
    const raw = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    expect(raw.theme).toBe("dark");
  });

  it("некорректный патч → ZodError", async () => {
    const { updateSettings } = await freshSettings();
    expect(() => updateSettings({ downloadsDir: "" })).toThrow();
  });

  it("cookiesFromBrowser: персист, сброс в null, невалидный браузер → ZodError", async () => {
    const { loadSettings, updateSettings } = await freshSettings();
    loadSettings();
    const s = updateSettings({ cookiesFromBrowser: "chrome" });
    expect(s.cookiesFromBrowser).toBe("chrome");
    const raw = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    expect(raw.cookiesFromBrowser).toBe("chrome");
    // выключение cookies
    expect(
      updateSettings({ cookiesFromBrowser: null }).cookiesFromBrowser,
    ).toBeNull();
    // неизвестный браузер не проходит валидацию
    expect(() =>
      updateSettings({ cookiesFromBrowser: "netscape" as never }),
    ).toThrow();
  });

  it("cookiesFile: персист и сброс в null", async () => {
    const { loadSettings, updateSettings } = await freshSettings();
    loadSettings();
    const s = updateSettings({ cookiesFile: "/tmp/cookies.txt" });
    expect(s.cookiesFile).toBe("/tmp/cookies.txt");
    const raw = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    expect(raw.cookiesFile).toBe("/tmp/cookies.txt");
    // сброс файла
    expect(updateSettings({ cookiesFile: null }).cookiesFile).toBeNull();
  });

  it("язык по умолчанию: русская локаль → ru", async () => {
    localeHolder.locale = "ru";
    const { loadSettings } = await freshSettings();
    expect(loadSettings().language).toBe("ru");
  });

  it("язык по умолчанию: en и прочие локали → en", async () => {
    for (const locale of ["en-US", "en", "de-DE", "fr-FR"]) {
      localeHolder.locale = locale;
      const { loadSettings } = await freshSettings();
      expect(loadSettings().language, locale).toBe("en");
    }
  });

  it("сохранённый язык приоритетнее системной локали", async () => {
    localeHolder.locale = "ru-RU";
    fs.writeFileSync(settingsFile, JSON.stringify({ language: "en" }));
    const { loadSettings } = await freshSettings();
    expect(loadSettings().language).toBe("en");
  });

  it("language сохраняется в settings.json", async () => {
    const { loadSettings, updateSettings } = await freshSettings();
    loadSettings();
    const s = updateSettings({ language: "en" });
    expect(s.language).toBe("en");
    const raw = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    expect(raw.language).toBe("en");
  });
});
