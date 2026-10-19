/** Машиночитаемые коды ошибок задач (порт из yt-downloader). */

export const ERROR_CODES = [
  "cancelled",
  "title_failed",
  "download_failed",
  "file_missing",
  "unknown",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(value: string | null): value is ErrorCode {
  return value !== null && (ERROR_CODES as readonly string[]).includes(value);
}
