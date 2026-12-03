/**
 * Механизм интернационализации: каталоги сообщений для main и renderer.
 * Без внешних зависимостей — тип Messages выводится из ru.ts, en.ts
 * типизируется по нему (компилятор гарантирует полный паритет ключей).
 *
 * Выбор языка: сохранённая настройка `language` (settings.json) имеет
 * приоритет; при первом запуске — detectLanguage по системной локали.
 */
import type { Language } from "../types";
import { ru, type Messages } from "./ru";
import { en } from "./en";

export type { Messages };

export const MESSAGES: Record<Language, Messages> = { ru, en };

/** Каталог сообщений для языка. */
export function messages(lang: Language): Messages {
  return MESSAGES[lang];
}

/**
 * Определяет язык по системной локали (BCP 47): ru* → русский,
 * всё остальное (включая en и неизвестные локали) → английский.
 */
export function detectLanguage(locale: string | null | undefined): Language {
  return locale != null && locale.toLowerCase().startsWith("ru") ? "ru" : "en";
}
