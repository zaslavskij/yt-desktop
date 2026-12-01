/**
 * Чистая логика темы интерфейса: цикл переключения и метки.
 */
import { describe, it, expect } from "vitest";
import {
  nextTheme,
  THEME_ORDER,
  THEME_LABELS,
} from "../src/renderer/src/lib/theme";
import type { Theme } from "../src/shared/types";

describe("theme", () => {
  it("цикл переключения: light → dark → system → light", () => {
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("system");
    expect(nextTheme("system")).toBe("light");
  });

  it("порядок цикла покрывает все темы", () => {
    expect([...THEME_ORDER].sort()).toEqual(["dark", "light", "system"]);
  });

  it("метки определены для каждой темы", () => {
    for (const t of THEME_ORDER as Theme[]) {
      expect(THEME_LABELS[t]).toBeTruthy();
    }
  });
});
