/**
 * Чистая логика темы интерфейса (без Electron и DOM).
 * Тема применяется в main через nativeTheme.themeSource —
 * она управляет prefers-color-scheme в renderer (dark:-варианты Tailwind).
 * Метки тем (light/dark/system) живут в каталоге i18n (shared/i18n).
 */
import type { Theme } from "@shared/types";

/**
 * Порядок позиций переключателя-слайдера слева направо:
 * «как в системе» → светлая → тёмная.
 */
export const THEME_SLIDER_ORDER: readonly Theme[] = ["system", "light", "dark"];

/** Позиция бегунка слайдера (0/1/2) для темы. */
export function themeIndex(theme: Theme): number {
  return THEME_SLIDER_ORDER.indexOf(theme);
}
