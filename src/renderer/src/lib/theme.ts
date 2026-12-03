/**
 * Чистая логика темы интерфейса (без Electron и DOM).
 * Тема применяется в main через nativeTheme.themeSource —
 * она управляет prefers-color-scheme в renderer (dark:-варианты Tailwind).
 * Метки тем (light/dark/system) живут в каталоге i18n (shared/i18n).
 */
import type { Theme } from "@shared/types";

/** Порядок цикла переключения темы кнопкой. */
export const THEME_ORDER: readonly Theme[] = ["light", "dark", "system"];

/** Следующая тема в цикле: light → dark → system → light. */
export function nextTheme(current: Theme): Theme {
  const i = THEME_ORDER.indexOf(current);
  return THEME_ORDER[(i + 1) % THEME_ORDER.length];
}
