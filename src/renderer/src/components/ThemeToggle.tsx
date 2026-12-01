import type { Theme } from "@shared/types";
import { useSettingsStore } from "@/stores/settings";
import { nextTheme, THEME_LABELS } from "@/lib/theme";

/** Иконки режимов темы (в стиле остальных SVG проекта). */
const THEME_ICONS: Record<Theme, React.ReactNode> = {
  // Солнце — светлая тема
  light: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  ),
  // Луна — тёмная тема
  dark: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
    </svg>
  ),
  // Монитор — следовать за системой
  system: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  ),
};

/**
 * Кнопка переключения темы (правый верхний угол шапки).
 * Клик циклически меняет тему: светлая → тёмная → системная.
 * Тема применяется мгновенно (nativeTheme.themeSource в main)
 * и сохраняется в settings.json.
 */
export function ThemeToggle() {
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const next = nextTheme(theme);

  return (
    <button
      type="button"
      onClick={() => void setTheme(next)}
      title={`Тема: ${THEME_LABELS[theme].toLowerCase()} (нажмите — ${THEME_LABELS[next].toLowerCase()})`}
      aria-label={`Тема интерфейса: ${THEME_LABELS[theme]}. Нажмите, чтобы переключить на ${THEME_LABELS[next].toLowerCase()}`}
      className="border-line text-ink-2 hover:bg-surface-3 hover:text-ink cursor-pointer rounded-lg border p-2 transition-colors"
    >
      {THEME_ICONS[theme]}
    </button>
  );
}
