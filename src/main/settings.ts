/**
 * Настройки приложения (main-процесс) с персистом в userData/settings.json.
 * Единственный источник правды: renderer читает/пишет через IPC.
 */
import { app, nativeTheme } from "electron";
import fs from "fs";
import path from "path";
import { settingsPatchSchema } from "../shared/types";
import type { AppSettings, SettingsPatch } from "../shared/types";
import { detectLanguage } from "../shared/i18n";
import { defaultDownloadsDir } from "./paths";

function defaults(): AppSettings {
  return {
    downloadsDir: defaultDownloadsDir(),
    videoQuality: "max",
    audioQuality: "high",
    audioOnly: false,
    theme: "system",
    // Язык по умолчанию — из системной локали (ru → русский, иначе английский);
    // сохранённое значение из settings.json перекрывает дефолт при загрузке.
    language: detectLanguage(app.getLocale()),
    // Cookies из браузера выключены, пока пользователь не выберет браузер
    cookiesFromBrowser: null,
    // Файл cookies.txt не используется, пока пользователь не выберет файл
    cookiesFile: null,
  };
}

let current: AppSettings = defaults();
let loaded = false;

/**
 * Применяет тему к Chromium: nativeTheme.themeSource управляет
 * prefers-color-scheme в renderer (штатный dark:-вариант Tailwind),
 * рамками окна macOS и нативными контролями. «system» — следовать за OS.
 */
function applyThemeSource(): void {
  nativeTheme.themeSource = current.theme;
}

function settingsFile(): string {
  return path.join(app.getPath("userData"), "settings.json");
}

/** Загружает настройки из файла (при старте приложения). Битый файл → дефолты. */
export function loadSettings(): AppSettings {
  if (loaded) return getSettings();
  loaded = true;
  try {
    const raw = fs.readFileSync(settingsFile(), "utf8");
    const patch = settingsPatchSchema.parse(JSON.parse(raw));
    current = { ...defaults(), ...patch };
  } catch {
    /* файла нет или он повреждён — используем дефолты */
  }
  applyThemeSource();
  return getSettings();
}

export function getSettings(): AppSettings {
  return { ...current };
}

/** Применяет патч, валидирует и сохраняет в settings.json. */
export function updateSettings(patch: SettingsPatch): AppSettings {
  const parsed = settingsPatchSchema.parse(patch);
  current = { ...current, ...parsed };
  applyThemeSource();
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(current, null, 2));
  } catch (e) {
    // не удалось сохранить — не блокируем работу, но фиксируем в логе
    console.error(
      `[settings] не удалось сохранить настройки: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  return getSettings();
}
