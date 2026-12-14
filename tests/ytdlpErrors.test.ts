/**
 * Тесты классификатора ошибок yt-dlp: бот-челлендж YouTube,
 * rate limit (429) и сбои чтения cookies из браузера.
 */
import { describe, it, expect } from "vitest";
import {
  classifyYtdlpError,
  classifiedMessage,
  isFdaBlocked,
} from "../src/main/downloader/ytdlpErrors";
import { messages } from "../src/shared/i18n";

/** Реальный вывод из продакшена (типографский апостроф в «you’re»). */
const BOT =
  "ERROR: [youtube] lEvv0Cop0TI: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication.";
const RATE =
  "WARNING: [youtube] lEvv0Cop0TI: Unable to download webpage: HTTP Error 429: Too Many Requests (caused by <HTTPError 429: Too Many Requests>)";
const COOKIES =
  "ERROR: unable to extract cookies from chrome: could not find cookies database";
/** Реальный вывод продакшена: падение EJS-решателя n-челленджа. */
const CHALLENGE =
  "WARNING: [youtube] C-UzT_6Bn2E: n challenge solving failed: Some formats may be missing. Ensure you have a supported JavaScript runtime and challenge solver script distribution installed. For more details, refer to https://github.com/yt-dlp/yt-dlp/wiki/EJS | ERROR: [youtube] C-UzT_6Bn2E: The page needs to be reloaded.";

describe("classifyYtdlpError", () => {
  it("«Sign in to confirm you're not a bot» → auth_required (включая типографский апостроф)", () => {
    expect(classifyYtdlpError(BOT)).toBe("auth_required");
    expect(classifyYtdlpError(BOT.replace("’", "'"))).toBe("auth_required");
    expect(classifyYtdlpError("ERROR: Please sign in to confirm you")).toBe(
      "auth_required",
    );
  });

  it("HTTP 429 → rate_limited", () => {
    expect(classifyYtdlpError(RATE)).toBe("rate_limited");
    expect(classifyYtdlpError("ERROR: Too Many Requests")).toBe("rate_limited");
  });

  it("сбой извлечения cookies → cookies_failed (приоритетнее бот-челленджа)", () => {
    expect(classifyYtdlpError(COOKIES)).toBe("cookies_failed");
    expect(classifyYtdlpError(`${COOKIES}\n${BOT}`)).toBe("cookies_failed");
  });

  it("«n challenge solving failed» / «The page needs to be reloaded» → challenge_failed", () => {
    expect(classifyYtdlpError(CHALLENGE)).toBe("challenge_failed");
    expect(classifyYtdlpError("ERROR: The page needs to be reloaded.")).toBe(
      "challenge_failed",
    );
    // бот-челлендж приоритетнее challenge_failed
    expect(classifyYtdlpError(`${CHALLENGE}\n${BOT}`)).toBe("auth_required");
  });

  it("бот-челлендж приоритетнее 429", () => {
    expect(classifyYtdlpError(`${RATE}\n${BOT}`)).toBe("auth_required");
  });

  it("неизвестный вывод → null", () => {
    expect(classifyYtdlpError("ERROR: Video unavailable")).toBeNull();
    expect(classifyYtdlpError("")).toBeNull();
  });
});

describe("classifiedMessage", () => {
  it("подсказка про cookies + хвост вывода; без хвоста нет « — »", () => {
    const m = messages("ru");
    const msg = classifiedMessage(m, "auth_required", "boom", null);
    expect(msg).toContain("cookies");
    expect(msg).toContain("boom");
    expect(classifiedMessage(m, "rate_limited", "boom", null)).toContain("429");
    expect(classifiedMessage(m, "rate_limited", "", null)).not.toContain(" — ");
  });

  it("cookiesFailed называет браузер; без браузера — общая формулировка", () => {
    const m = messages("ru");
    expect(classifiedMessage(m, "cookies_failed", "", "chrome")).toContain(
      "из браузера Chrome",
    );
    expect(classifiedMessage(m, "cookies_failed", "", null)).not.toContain(
      "из браузера",
    );
  });

  it("TCC-блокировка (нет Full Disk Access) → подсказка про FDA", () => {
    const m = messages("ru");
    // Реальный вывод: macOS блокирует каталог Chrome, yt-dlp видит ENOENT
    const real =
      'ERROR: could not find chrome cookies database in "/Users/x/Library/Application Support/Google/Chrome"';
    expect(classifiedMessage(m, "cookies_failed", real, "chrome")).toContain(
      "Full Disk Access",
    );
    expect(
      classifiedMessage(
        m,
        "cookies_failed",
        "ERROR: unable to extract cookies from chrome: Operation not permitted",
        "chrome",
      ),
    ).toContain("Full Disk Access");
  });

  it("прочие сбои cookies — без подсказки FDA", () => {
    const m = messages("ru");
    const msg = classifiedMessage(
      m,
      "cookies_failed",
      "ERROR: failed to decrypt with keyring",
      "chrome",
    );
    expect(msg).toContain("Не удалось прочитать cookies");
    expect(msg).not.toContain("Full Disk Access");
    expect(
      classifiedMessage(
        m,
        "cookies_failed",
        "ERROR: unsupported browser",
        null,
      ),
    ).not.toContain("Full Disk Access");
  });

  it("isFdaBlocked: маркеры TCC → true, прочее → false", () => {
    expect(isFdaBlocked("ERROR: Operation not permitted")).toBe(true);
    expect(isFdaBlocked("could not find chrome cookies database")).toBe(true);
    expect(isFdaBlocked("ERROR: Permission denied")).toBe(true);
    expect(isFdaBlocked("ERROR: unsupported browser")).toBe(false);
    expect(isFdaBlocked("")).toBe(false);
  });

  it("challengeFailed подсказывает обновление yt-dlp + хвост вывода", () => {
    const m = messages("ru");
    const msg = classifiedMessage(m, "challenge_failed", "boom", null);
    expect(msg).toContain("fetch-bins");
    expect(msg).toContain("boom");
  });
});
