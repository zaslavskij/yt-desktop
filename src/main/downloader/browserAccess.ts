/**
 * Preflight-проверка доступа к cookies-данным браузера на macOS.
 * macOS (TCC) блокирует чтение данных браузера без Full Disk Access —
 * yt-dlp в этом случае отвечает «could not find … cookies database».
 * Проверка ловит блокировку ДО запуска yt-dlp и даёт понятную подсказку.
 *
 * Проверяется доступность каталога данных браузера (best-effort): это
 * отличает TCC-блокировку (no_access) от отсутствия браузера (not_found).
 */
import fs from "fs";
import os from "os";
import path from "path";
import type { CookiesAccessStatus, CookiesBrowser } from "../../shared/types";

/** Чтение каталога/файла — точка подмены для тестов (в prod — fs). */
export type PathProbe = (p: string) => void;

/** Кандидаты путей с cookies-данными браузера (каталоги на macOS). */
function cookieDataPaths(browser: CookiesBrowser, home: string): string[] {
  const appSupport = path.join(home, "Library", "Application Support");
  switch (browser) {
    case "chrome":
      return [path.join(appSupport, "Google", "Chrome")];
    case "chromium":
      return [path.join(appSupport, "Chromium")];
    case "edge":
      return [path.join(appSupport, "Microsoft Edge")];
    case "brave":
      return [path.join(appSupport, "BraveSoftware", "Brave-Browser")];
    case "opera":
      return [path.join(appSupport, "com.operasoftware.Opera")];
    case "vivaldi":
      return [path.join(appSupport, "Vivaldi")];
    case "firefox":
      return [path.join(appSupport, "Firefox")];
    case "safari":
      // Safari хранит cookies в ~/Library/Cookies; на новых macOS —
      // дополнительно в песочнице контейнера. Проверяем оба варианта.
      return [
        path.join(home, "Library", "Cookies"),
        path.join(
          home,
          "Library",
          "Containers",
          "com.apple.Safari",
          "Data",
          "Library",
          "Cookies",
        ),
      ];
  }
}

const isDenied = (e: unknown): boolean => {
  const code = (e as NodeJS.ErrnoException | null)?.code;
  return code === "EPERM" || code === "EACCES";
};

/**
 * Статус доступа к cookies-данным браузера:
 * ok — какой-либо каталог данных читается;
 * no_access — каталог существует, но macOS блокирует чтение (TCC/Full Disk Access);
 * not_found — браузер не установлен (данных нет ни в одном месте).
 */
export function cookiesAccessStatus(
  browser: CookiesBrowser,
  home: string = os.homedir(),
  probe: PathProbe = (p) => void fs.readdirSync(p),
): CookiesAccessStatus {
  let denied = false;
  for (const p of cookieDataPaths(browser, home)) {
    try {
      probe(p);
      return "ok";
    } catch (e) {
      // EPERM/EACCES — TCC-блокировка; ENOENT — браузер не установлен
      if (isDenied(e)) denied = true;
    }
  }
  return denied ? "no_access" : "not_found";
}
