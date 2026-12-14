/**
 * Компонентный тест тоста (renderer): кнопка закрытия, авто-скрытие
 * и пауза при наведении (единственный таймер живёт в Toast).
 */
// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  act,
} from "@testing-library/react";
import Toast from "@/components/ui/Toast";
import { useSettingsStore } from "@/stores/settings";
import type { AppSettings } from "@shared/types";

vi.mock("@/lib/ipc", () => ({
  ipc: {},
}));

const SETTINGS: AppSettings = {
  downloadsDir: "/tmp",
  videoQuality: "max",
  audioQuality: "high",
  audioOnly: false,
  theme: "system",
  language: "ru",
  cookiesFromBrowser: null,
  cookiesFile: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  useSettingsStore.setState({ ...SETTINGS, loaded: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Toast", () => {
  it("без сообщения ничего не рендерит", () => {
    const { container } = render(<Toast message={null} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it("кнопка закрытия вызывает onClose", () => {
    const onClose = vi.fn();
    render(<Toast message="Ошибка" onClose={onClose} />);
    expect(screen.getByRole("alert").textContent).toContain("Ошибка");
    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("авто-скрытие через 5 секунд", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<Toast message="Ошибка" onClose={onClose} />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("наведение ставит авто-скрытие на паузу", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<Toast message="Ошибка" onClose={onClose} />);
    fireEvent.mouseEnter(screen.getByRole("alert"));
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole("alert"));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onClose).toHaveBeenCalled();
  });
});
