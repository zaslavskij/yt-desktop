/**
 * Тесты классификатора ошибок yt-dlp: бот-челлендж YouTube,
 * rate limit (429) и сбои чтения cookies из браузера.
 */
import { describe, it, expect } from "vitest";
import {
  classifyYtdlpError,
  classifiedMessage,
} from "../src/main/downloader/ytdlpErrors";
import { messages } from "../src/shared/i18n";

/** Реальный вывод из продакшена (типографский апостроф в «you’re»). */
const BOT =
  "ERROR: [youtube] lEvv0Cop0TI: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication.";
const RATE =
  "WARNING: [youtube] lEvv0Cop0TI: Unable to download webpage: HTTP Error 429: Too Many Requests (caused by <HTTPError 429: Too Many Requests>)";
const COOKIES =
  "ERROR: unable to extract cookies from chrome: could not find cookies database";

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
});
