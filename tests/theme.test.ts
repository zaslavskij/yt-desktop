/**
 * Чистая логика темы интерфейса: цикл переключения.
 * Метки тем (light/dark/system) живут в каталоге i18n — их покрывает
 * tests/i18n.test.ts (полнота подписей для каждой темы).
 */
import { describe, it, expect } from "vitest";
import { nextTheme, THEME_ORDER } from "../src/renderer/src/lib/theme";

describe("theme", () => {
  it("цикл переключения: light → dark → system → light", () => {
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("system");
    expect(nextTheme("system")).toBe("light");
  });

  it("порядок цикла покрывает все темы", () => {
    expect([...THEME_ORDER].sort()).toEqual(["dark", "light", "system"]);
  });
});
