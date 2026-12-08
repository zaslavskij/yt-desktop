/**
 * Классификация ошибок yt-dlp по выводу stderr: бот-челлендж YouTube,
 * rate limit (429) и сбои чтения cookies из браузера.
 * Чистая логика без Electron — используется в jobRunner (обе фазы)
 * и worker.probeUrl, чтобы показывать понятные сообщения вместо сырого вывода.
 */
import type { CookiesBrowser } from "../../shared/types";
import type { Messages } from "../../shared/i18n";

/** Классифицированные коды ошибок (все входят в ErrorCode). */
export type YtdlpErrorClass =
  "auth_required" | "rate_limited" | "cookies_failed";

/**
 * Маркеры в выводе yt-dlp (в нижнем регистре).
 * Порядок групп — приоритет: сбой чтения cookies важнее бот-челленджа
 * (если cookies не прочитались, стену «не бот» без них и так не взять),
 * бот-челлендж — важнее 429 (он устойчивее лечится cookies).
 */
const MARKERS: { cls: YtdlpErrorClass; markers: string[] }[] = [
  {
    cls: "cookies_failed",
    markers: [
      "unable to extract cookies",
      "unsupported browser",
      "cookies database",
      "cookies.sqlite",
      "failed to decrypt",
      "keyring",
    ],
  },
  {
    cls: "auth_required",
    markers: ["sign in to confirm", "not a bot"],
  },
  {
    cls: "rate_limited",
    markers: ["http error 429", "too many requests"],
  },
];

/**
 * Определяет класс ошибки по тексту вывода yt-dlp (обычно stderrTail).
 * Возвращает null, если вывод не похож на известные блокировки.
 */
export function classifyYtdlpError(text: string): YtdlpErrorClass | null {
  const lower = text.toLowerCase();
  for (const { cls, markers } of MARKERS) {
    if (markers.some((m) => lower.includes(m))) return cls;
  }
  return null;
}

/**
 * Человекочитаемое сообщение для классифицированной ошибки:
 * подсказка (включить cookies / подождать) + сырой хвост для отладки.
 */
export function classifiedMessage(
  m: Messages,
  cls: YtdlpErrorClass,
  tail: string,
  browser: CookiesBrowser | null,
): string {
  switch (cls) {
    case "auth_required":
      return m.domain.authRequired(tail);
    case "rate_limited":
      return m.domain.rateLimited(tail);
    case "cookies_failed":
      return m.domain.cookiesFailed(browser ? m.cookies[browser] : "", tail);
  }
}
