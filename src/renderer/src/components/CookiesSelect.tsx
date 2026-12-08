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
 * Прозрачность: tooltip раскрывает назначение cookies ещё до включения,
 * а при выбранном браузере под контролом показывается подсказка
 * (`cookies.hint`) — что cookies читаются только для YouTube и никуда
 * не передаются. Тексты — в каталоге i18n, детали — в README/PRIVACY.md.
 *
 * Хром и стрелка — как в LanguageSelect (appearance-none + inline SVG).
 */
export function CookiesSelect() {
  const cookiesFromBrowser = useSettingsStore((s) => s.cookiesFromBrowser);
  const setCookiesFromBrowser = useSettingsStore(
    (s) => s.setCookiesFromBrowser,
  );
  const m = useMessages();

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="relative inline-block">
        <select
          value={cookiesFromBrowser ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            void setCookiesFromBrowser(v === "" ? null : (v as CookiesBrowser));
          }}
          title={`${m.cookies.label} — ${m.cookies.hint} ${m.cookies.keychainHint}`}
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
      {/* Видимая подсказка о назначении cookies — только когда они включены */}
      {cookiesFromBrowser !== null && (
        <p className="text-ink-3 max-w-56 text-right text-xs leading-snug">
          {m.cookies.hint}
        </p>
      )}
    </div>
  );
}
