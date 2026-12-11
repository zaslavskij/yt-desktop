/**
 * Тесты preflight-проверки доступа к cookies-данным браузера:
 * TCC-блокировка macOS (нет Full Disk Access) vs отсутствие браузера.
 */
import { describe, it, expect } from "vitest";
import path from "path";
import { cookiesAccessStatus } from "../src/main/downloader/browserAccess";

/** Ошибка fs с кодом (EPERM/ENOENT и т. п.). */
const fsErr = (code: string) => Object.assign(new Error(code), { code });

describe("cookiesAccessStatus", () => {
  it("каталог данных читается → ok", () => {
    expect(cookiesAccessStatus("chrome", "/home/u", () => {})).toBe("ok");
  });

  it("EPERM / EACCES → no_access (TCC-блокировка macOS)", () => {
    expect(
      cookiesAccessStatus("chrome", "/home/u", () => {
        throw fsErr("EPERM");
      }),
    ).toBe("no_access");
    expect(
      cookiesAccessStatus("chrome", "/home/u", () => {
        throw fsErr("EACCES");
      }),
    ).toBe("no_access");
  });

  it("ENOENT → not_found (браузер не установлен)", () => {
    expect(
      cookiesAccessStatus("firefox", "/home/u", () => {
        throw fsErr("ENOENT");
      }),
    ).toBe("not_found");
  });

  it("safari: первый путь заблокирован, второй читается → ok", () => {
    let calls = 0;
    expect(
      cookiesAccessStatus("safari", "/home/u", () => {
        calls += 1;
        if (calls === 1) throw fsErr("EPERM");
      }),
    ).toBe("ok");
  });

  it("safari: оба пути без доступа → no_access; оба отсутствуют → not_found", () => {
    expect(
      cookiesAccessStatus("safari", "/home/u", () => {
        throw fsErr("EPERM");
      }),
    ).toBe("no_access");
    expect(
      cookiesAccessStatus("safari", "/home/u", () => {
        throw fsErr("ENOENT");
      }),
    ).toBe("not_found");
  });

  it("пути строятся от home (chrome → Google/Chrome)", () => {
    const seen: string[] = [];
    cookiesAccessStatus("chrome", "/home/u", (p) => void seen.push(p));
    expect(seen).toEqual([
      path.join(
        "/home/u",
        "Library",
        "Application Support",
        "Google",
        "Chrome",
      ),
    ]);
  });
});
