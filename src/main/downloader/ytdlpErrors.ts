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
  "auth_required" | "rate_limited" | "cookies_failed" | "challenge_failed";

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
    cls: "challenge_failed",
    markers: [
      "n challenge",
      "error solving",
      "the page needs to be reloaded",
      "challenge solver",
    ],
  },
  {
    cls: "rate_limited",
    markers: ["http error 429", "too many requests"],
  },
];

/**
 * Маркеры TCC-блокировки macOS (нет Full Disk Access): yt-dlp не может
 * прочитать данные браузера и маскирует это как «база не найдена»
 * (ENOENT из-за запрета на просмотр каталога) или «нет прав».
 */
const FDA_MARKERS = [
  "operation not permitted",
  "permission denied",
  "could not find",
];

/**
 * Похоже ли на TCC-блокировку macOS (для подсказки про Full Disk Access).
 * Проверяется только внутри cookies_failed: маркеры широкие, но в других
 * классах подсказка про FDA не нужна.
 */
export function isFdaBlocked(text: string): boolean {
  const lower = text.toLowerCase();
  return FDA_MARKERS.some((m) => lower.includes(m));
}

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
    case "challenge_failed":
      return m.domain.challengeFailed(tail);
    case "cookies_failed": {
      const base = m.domain.cookiesFailed(
        browser ? m.cookies[browser] : "",
        tail,
      );
      // TCC-блокировка (нет Full Disk Access) — подсказываем реальное решение
      return isFdaBlocked(tail) ? `${base} ${m.cookies.fdaHint}` : base;
    }
  }
}
