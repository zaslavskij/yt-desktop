/**
 * Чистая логика темы интерфейса (без Electron и DOM).
 * Тема применяется в main через nativeTheme.themeSource —
 * она управляет prefers-color-scheme в renderer (dark:-варианты Tailwind).
 */
import type { Theme } from "@shared/types";

/** Порядок цикла переключения темы кнопкой. */
export const THEME_ORDER: readonly Theme[] = ["light", "dark", "system"];

/** Метки для UI (title/aria-label кнопки темы). */
export const THEME_LABELS: Record<Theme, string> = {
  light: "Светлая",
  dark: "Тёмная",
  system: "Системная",
};

/** Следующая тема в цикле: light → dark → system → light. */
export function nextTheme(current: Theme): Theme {
  const i = THEME_ORDER.indexOf(current);
  return THEME_ORDER[(i + 1) % THEME_ORDER.length];
}
