/**
 * Компонентный smoke-тест подвала с версией приложения (renderer).
 * jsdom включается директивой; ipc мокается целиком (window.api → main).
 */
// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { AppFooter } from "@/components/AppFooter";
import { useSettingsStore } from "@/stores/settings";

const { versionMock } = vi.hoisted(() => ({
  versionMock: vi.fn(),
}));

vi.mock("@/lib/ipc", () => ({
  ipc: {
    app: { version: () => versionMock() },
    settings: {
      get: vi.fn(),
      set: vi.fn(),
    },
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Детерминированный язык: футер сам настройки не грузит (load — в App)
  useSettingsStore.setState({ language: "ru" });
});

afterEach(cleanup);

describe("AppFooter", () => {
  it("показывает номер версии, полученный через app:version", async () => {
    versionMock.mockResolvedValue("1.2.3");
    render(<AppFooter />);
    expect(await screen.findByText("Версия 1.2.3")).toBeTruthy();
  });

  it("не рендерится, пока версия не получена", async () => {
    let resolve!: (v: string) => void;
    versionMock.mockReturnValue(
      new Promise<string>((r) => {
        resolve = r;
      }),
    );
    const { container } = render(<AppFooter />);
    expect(container.textContent).toBe("");
    resolve("1.2.3");
    await waitFor(() => expect(screen.getByText("Версия 1.2.3")).toBeTruthy());
  });

  it("подпись берётся из каталога языка (en)", async () => {
    useSettingsStore.setState({ language: "en" });
    versionMock.mockResolvedValue("1.2.3");
    render(<AppFooter />);
    expect(await screen.findByText("Version 1.2.3")).toBeTruthy();
  });
});
