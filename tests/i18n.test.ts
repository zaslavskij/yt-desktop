/**
 * Тесты механизма интернационализации: детект языка по локали,
 * паритет ключей каталогов ru/en, полнота подписей для enum-значений.
 */
import { describe, it, expect } from "vitest";
import { MESSAGES, messages, detectLanguage } from "../src/shared/i18n";
import {
  LANGUAGES,
  ERROR_CODES,
  VIDEO_QUALITIES,
  AUDIO_QUALITIES,
  COOKIES_BROWSERS,
  THEMES,
} from "../src/shared/types";

/** Плоские ключи каталога (вложенные группы — через точку). */
function flatKeys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "object" && v !== null
      ? flatKeys(v as object, key)
      : [key];
  });
}

describe("detectLanguage", () => {
  it("русская локаль → ru", () => {
    expect(detectLanguage("ru")).toBe("ru");
    expect(detectLanguage("ru-RU")).toBe("ru");
    expect(detectLanguage("RU-ru")).toBe("ru");
  });

  it("английская и любые другие локали → en", () => {
    expect(detectLanguage("en")).toBe("en");
    expect(detectLanguage("en-US")).toBe("en");
    expect(detectLanguage("de-DE")).toBe("en");
    expect(detectLanguage("fr-FR")).toBe("en");
    expect(detectLanguage("")).toBe("en");
    expect(detectLanguage(null)).toBe("en");
    expect(detectLanguage(undefined)).toBe("en");
  });
});

describe("каталоги сообщений", () => {
  it("messages() возвращает каталог по языку", () => {
    for (const lang of LANGUAGES) {
      expect(messages(lang)).toBe(MESSAGES[lang]);
    }
  });

  it("en повторяет все ключи ru (паритет каталогов)", () => {
    expect(flatKeys(MESSAGES.en).sort()).toEqual(flatKeys(MESSAGES.ru).sort());
  });

  it("подписи определены для всех кодов ошибок и уровней качества", () => {
    for (const lang of LANGUAGES) {
      const m = messages(lang);
      for (const code of ERROR_CODES) {
        expect(m.labels.error[code], `${lang}.${code}`).toBeTruthy();
      }
      for (const q of VIDEO_QUALITIES) {
        expect(m.labels.videoQuality[q], `${lang}.${q}`).toBeTruthy();
      }
      for (const q of AUDIO_QUALITIES) {
        expect(m.labels.audioQuality[q], `${lang}.${q}`).toBeTruthy();
      }
      for (const t of THEMES) {
        expect(m.theme[t], `${lang}.${t}`).toBeTruthy();
      }
      expect(m.cookies.label, `${lang}.cookies.label`).toBeTruthy();
      expect(m.cookies.off, `${lang}.cookies.off`).toBeTruthy();
      expect(m.cookies.hint, `${lang}.cookies.hint`).toBeTruthy();
      expect(
        m.cookies.keychainHint,
        `${lang}.cookies.keychainHint`,
      ).toBeTruthy();
      expect(m.cookies.fdaHint, `${lang}.cookies.fdaHint`).toBeTruthy();
      expect(
        m.cookies.checkNoAccess("X"),
        `${lang}.cookies.checkNoAccess`,
      ).toBeTruthy();
      expect(
        m.cookies.checkNotFound("X"),
        `${lang}.cookies.checkNotFound`,
      ).toBeTruthy();
      expect(m.cookies.fileLabel, `${lang}.cookies.fileLabel`).toBeTruthy();
      expect(m.cookies.filePick, `${lang}.cookies.filePick`).toBeTruthy();
      expect(m.cookies.fileClear, `${lang}.cookies.fileClear`).toBeTruthy();
      expect(m.cookies.fileHint, `${lang}.cookies.fileHint`).toBeTruthy();
      for (const b of COOKIES_BROWSERS) {
        expect(m.cookies[b], `${lang}.cookies.${b}`).toBeTruthy();
      }
    }
  });

  it("интерполяция шаблонов ошибок: код и хвост подставляются", () => {
    for (const lang of LANGUAGES) {
      const m = messages(lang);
      expect(m.domain.probeExit(1, "boom")).toContain("1");
      expect(m.domain.probeExit(1, "boom")).toContain("boom");
      expect(m.domain.probeExit(1, "")).not.toContain(" — ");
      expect(m.domain.parseMetadata("bad json")).toContain("bad json");
    }
  });
});
