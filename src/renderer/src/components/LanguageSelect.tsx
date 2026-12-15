import type { Language } from "@shared/types";
import { LANGUAGES } from "@shared/types";
import { useSettingsStore } from "@/stores/settings";
import { useMessages } from "@/hooks/useMessages";

/** Названия языков — эндонимы (пишутся на своём языке, не переводятся). */
const LANGUAGE_NAMES: Record<Language, string> = {
  ru: "Русский",
  en: "English",
};

/**
 * Выпадающий список языка интерфейса (правее переключения темы).
 * Выбор применяется сразу и сохраняется в settings.json
 * (см. stores/settings.setLanguage).
 *
 * Стрелка — своя (appearance-none + inline SVG): нативная стрелка
 * menulist в Chromium прижата к правому краю и не отступает по padding,
 * а остальной контрол и так кастомный (рамка/цвета — токены).
 */
export function LanguageSelect() {
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const m = useMessages();

  return (
    <div className="flex flex-col items-end gap-1">
      {/* h-5: одинаковая высота строки подписи во всех колонках панели —
          контролы делят общий верхний край (см. ThemeToggle/CookiesSelect) */}
      <span className="text-ink-3 flex h-5 items-center text-xs font-medium">
        {m.language.caption}
      </span>
      <div className="relative inline-block">
        <select
          value={language}
          onChange={(e) => void setLanguage(e.target.value as Language)}
          title={m.language.label}
          aria-label={m.language.label}
          className="border-line bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink focus:border-accent focus:ring-accent/20 cursor-pointer appearance-none rounded-lg border py-2 pr-8 pl-2.5 text-sm transition-colors focus:ring-2 focus:outline-none"
        >
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {LANGUAGE_NAMES[l]}
            </option>
          ))}
        </select>
        {/* Стрелка выпадающего списка (pointer-events-none — клик уходит в select) */}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="text-ink-3 pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </div>
    </div>
  );
}
