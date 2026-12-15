import type { Theme } from "@shared/types";
import { useSettingsStore } from "@/stores/settings";
import { useMessages } from "@/hooks/useMessages";
import { THEME_SLIDER_ORDER, themeIndex } from "@/lib/theme";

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
 * Трёхпозиционный переключатель темы (правый верхний угол шапки):
 * сегментированный слайдер «системная → светлая → тёмная» с бегунком.
 * Клик по сегменту ставит тему напрямую (setTheme персистит выбор
 * в settings.json и включает transition-окно theme-anim).
 */
export function ThemeToggle() {
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const m = useMessages();

  return (
    <div className="flex flex-col items-end gap-1">
      {/* h-5: одинаковая высота строки подписи во всех колонках панели —
          контролы делят общий верхний край (см. LanguageSelect/CookiesSelect) */}
      <span className="text-ink-3 flex h-5 items-center text-xs font-medium">
        {m.theme.caption}
      </span>
      <div
        role="radiogroup"
        aria-label={m.theme.label}
        title={m.theme.label}
        className="border-line bg-surface-2 relative flex items-center gap-1 rounded-lg border p-1"
      >
        {/* Бегунок: ширина = сегмент (1/3 дорожки минус зазоры), шаг = сегмент + gap-1 */}
        <div
          aria-hidden="true"
          className="theme-seg-thumb border-line bg-surface absolute top-1 bottom-1 left-1 w-[calc((100%_-_16px)/3)] rounded-md border shadow-sm"
          style={{
            transform: `translateX(calc(${themeIndex(theme)} * (100% + 4px)))`,
          }}
        />
        {THEME_SLIDER_ORDER.map((t) => {
          const active = t === theme;
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={m.theme[t]}
              title={m.theme[t]}
              onClick={() => void setTheme(t)}
              className={`focus-visible:ring-accent/20 relative z-10 flex h-7 min-w-9 flex-1 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none ${
                active
                  ? "text-ink"
                  : "text-ink-3 hover:bg-surface-3 hover:text-ink"
              }`}
            >
              {THEME_ICONS[t]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
