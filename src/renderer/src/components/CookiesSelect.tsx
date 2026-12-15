import { useCallback, useEffect, useState } from "react";
import type { CookiesBrowser } from "@shared/types";
import { COOKIES_BROWSERS } from "@shared/types";
import { useSettingsStore } from "@/stores/settings";
import { useMessages } from "@/hooks/useMessages";
import { useToast } from "@/hooks/useToast";
import { ipc } from "@/lib/ipc";
import Toast from "./ui/Toast";

/**
 * Выпадающий список браузера для чтения cookies YouTube
 * (--cookies-from-browser, правее переключения языка) и выбор файла
 * cookies.txt (--cookies, фолбэк для неподдерживаемых браузеров и
 * TCC-блокировок). Выбор применяется сразу и сохраняется в settings.json
 * (см. stores/settings.setCookiesFromBrowser / setCookiesFile); источники
 * взаимоисключаются, «Не использовать» — null. Выбор браузера запускает
 * preflight-проверку доступа (cookies:check) с Toast-подсказкой.
 *
 * Прозрачность: описание cookies (назначение + Keychain-промпт + файл) — в тултипе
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
  const cookiesFile = useSettingsStore((s) => s.cookiesFile);
  const setCookiesFile = useSettingsStore((s) => s.setCookiesFile);
  const m = useMessages();
  const { toast, showToast, hideToast } = useToast();
  // Тултип иконки: по hover и фокусу (клавиатура), клик — для тач-сценариев
  const [tipOpen, setTipOpen] = useState(false);

  /**
   * Preflight-проверка доступа к данным браузера (cookies:check): ловим
   * TCC-блокировку (нет Full Disk Access или устаревший grant после пересборки
   * .app) ДО запуска yt-dlp и показываем понятную подсказку. best-effort —
   * выбор не мешаем. Запускается эффектом — проверяется и сохранённое значение.
   */
  const checkAccess = useCallback(
    async (b: CookiesBrowser) => {
      try {
        const status = await ipc.cookies.check(b);
        if (status === "no_access")
          showToast(m.cookies.checkNoAccess(m.cookies[b]));
        else if (status === "not_found")
          showToast(m.cookies.checkNotFound(m.cookies[b]));
      } catch {
        /* preflight best-effort */
      }
    },
    [showToast, m],
  );

  // При выборе И при загрузке сохранённого значения (onChange не срабатывает
  // для уже выбранного браузера — иначе TCC-грабли видно только по факту ошибки)
  useEffect(() => {
    if (cookiesFromBrowser) void checkAccess(cookiesFromBrowser);
  }, [cookiesFromBrowser, checkAccess]);

  /** Выбор файла cookies.txt (Netscape) — фолбэк для неподдерживаемых браузеров. */
  const pickCookiesFile = async () => {
    const file = await ipc.files.pickFile();
    if (file) await setCookiesFile(file);
  };

  return (
    <div className="flex flex-col items-end gap-1">
      {/* Подпись + иконка тултипа с описанием cookies.
          h-5 — та же высота строки подписи, что и в ThemeToggle/LanguageSelect:
          контролы колонок панели делят общий верхний край */}
      <div
        className="relative flex h-5 items-center gap-1"
        onMouseEnter={() => setTipOpen(true)}
        onMouseLeave={() => setTipOpen(false)}
      >
        <span className="text-ink-3 text-xs font-medium">
          {m.cookies.caption}
        </span>
        <button
          type="button"
          aria-label={m.cookies.tooltipLabel}
          aria-describedby={tipOpen ? "cookies-tooltip" : undefined}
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
            <p>{m.cookies.fileHint}</p>
            {/* Ссылка на полную инструкцию; onMouseDown — чтобы blur иконки
                не снёс тултип до click (см. «Контекстное меню» в AGENTS.md) */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void ipc.app.openHelp()}
              className="text-accent hover:text-accent-hover cursor-pointer text-left underline-offset-2 hover:underline"
            >
              {m.cookies.helpLink}
            </button>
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

      {/* Фолбэк: файл cookies.txt (--cookies) для неподдерживаемых браузеров */}
      <div className="flex items-center gap-1.5">
        <span className="text-ink-3 text-xs font-medium">
          {m.cookies.fileCaption}
        </span>
        {cookiesFile ? (
          <>
            <span
              className="text-ink-2 max-w-48 truncate text-xs"
              title={cookiesFile}
            >
              {cookiesFile.split("/").pop() ?? cookiesFile}
            </span>
            <button
              type="button"
              aria-label={m.cookies.fileClear}
              onClick={() => void setCookiesFile(null)}
              className="text-ink-3 hover:text-danger cursor-pointer rounded-full p-0.5 transition-colors"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void pickCookiesFile()}
            className="text-accent hover:text-accent-hover cursor-pointer text-xs underline-offset-2 hover:underline"
          >
            {m.cookies.filePick}
          </button>
        )}
      </div>

      <Toast message={toast} onClose={hideToast} />
    </div>
  );
}
