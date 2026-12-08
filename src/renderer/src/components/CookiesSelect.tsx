import { useState } from "react";
import type { CookiesBrowser } from "@shared/types";
import { COOKIES_BROWSERS } from "@shared/types";
import { useSettingsStore } from "@/stores/settings";
import { useMessages } from "@/hooks/useMessages";

/**
 * Выпадающий список браузера для чтения cookies YouTube
 * (--cookies-from-browser, правее переключения языка).
 * Выбор применяется сразу и сохраняется в settings.json
 * (см. stores/settings.setCookiesFromBrowser); «Не использовать» — null.
 *
 * Прозрачность: описание cookies (назначение + Keychain-промпт) — в тултипе
 * иконки ⓘ рядом с подписью (hover/фокус, Escape закрывает), под контролом
 * ничего не дублируется. Тексты — в каталоге i18n, детали — в README/PRIVACY.md.
 *
 * Хром и стрелка — как в LanguageSelect (appearance-none + inline SVG).
 */
export function CookiesSelect() {
  const cookiesFromBrowser = useSettingsStore((s) => s.cookiesFromBrowser);
  const setCookiesFromBrowser = useSettingsStore(
    (s) => s.setCookiesFromBrowser,
  );
  const m = useMessages();
  // Тултип иконки: по hover и фокусу (клавиатура), клик — для тач-сценариев
  const [tipOpen, setTipOpen] = useState(false);

  return (
    <div className="flex flex-col items-end gap-1">
      {/* Подпись + иконка тултипа с описанием cookies */}
      <div className="relative flex items-center gap-1">
        <span className="text-ink-3 text-xs font-medium">
          {m.cookies.caption}
        </span>
        <button
          type="button"
          aria-label={m.cookies.tooltipLabel}
          aria-describedby={tipOpen ? "cookies-tooltip" : undefined}
          onMouseEnter={() => setTipOpen(true)}
          onMouseLeave={() => setTipOpen(false)}
          onFocus={() => setTipOpen(true)}
          onBlur={() => setTipOpen(false)}
          onClick={() => setTipOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setTipOpen(false);
          }}
          className="text-ink-3 hover:text-ink-2 cursor-help rounded-full p-0.5 transition-colors"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8h.01" />
            <path d="M11 12h1v4h1" />
          </svg>
        </button>
        {tipOpen && (
          <div
            id="cookies-tooltip"
            role="tooltip"
            className="border-line bg-surface-3 text-ink-2 absolute top-full right-0 z-50 mt-1.5 flex w-max max-w-80 flex-col gap-1.5 rounded-lg border px-3 py-2 text-xs leading-snug shadow-lg"
          >
            <p>{m.cookies.hint}</p>
            <p>{m.cookies.keychainHint}</p>
          </div>
        )}
      </div>
      <div className="relative inline-block">
        <select
          value={cookiesFromBrowser ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            void setCookiesFromBrowser(v === "" ? null : (v as CookiesBrowser));
          }}
          aria-label={m.cookies.label}
          className="border-line bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink focus:border-accent focus:ring-accent/20 cursor-pointer appearance-none rounded-lg border py-2 pr-8 pl-2.5 text-sm transition-colors focus:ring-2 focus:outline-none"
        >
          <option value="">{m.cookies.off}</option>
          {COOKIES_BROWSERS.map((b) => (
            <option key={b} value={b}>
              {m.cookies[b]}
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
