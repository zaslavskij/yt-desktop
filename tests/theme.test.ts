/**
 * Чистая логика темы интерфейса: порядок позиций слайдера.
 * Метки тем (light/dark/system) живут в каталоге i18n — их покрывает
 * tests/i18n.test.ts (полнота подписей для каждой темы).
 */
import { describe, it, expect } from "vitest";
import { THEME_SLIDER_ORDER, themeIndex } from "../src/renderer/src/lib/theme";

describe("theme", () => {
  it("порядок слайдера слева направо: системная → светлая → тёмная", () => {
    expect([...THEME_SLIDER_ORDER]).toEqual(["system", "light", "dark"]);
  });

  it("порядок слайдера покрывает все темы", () => {
    expect([...THEME_SLIDER_ORDER].sort()).toEqual(["dark", "light", "system"]);
  });

  it("themeIndex — позиция бегунка для каждой темы", () => {
    expect(themeIndex("system")).toBe(0);
    expect(themeIndex("light")).toBe(1);
    expect(themeIndex("dark")).toBe(2);
  });
});
