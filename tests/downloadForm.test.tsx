/**
 * Компонентный smoke-тест формы загрузки (renderer).
 * jsdom включается директивой — остальные тесты остаются в node.
 * ipc мокается целиком: useProbe и stores/settings ходят в main через window.api.
 */
// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import DownloadForm from "@/components/DownloadForm";
import type { AppSettings, ProbeResult } from "@shared/types";

const { probeMock, settingsGetMock, openPrivacyMock, openHelpMock } =
  vi.hoisted(() => ({
    probeMock: vi.fn(),
    settingsGetMock: vi.fn(),
    openPrivacyMock: vi.fn(),
    openHelpMock: vi.fn(),
  }));

vi.mock("@/lib/ipc", () => ({
  ipc: {
    jobs: { probe: (url: string) => probeMock(url) },
    settings: {
      get: () => settingsGetMock(),
      set: vi.fn(),
    },
    app: {
      openPrivacySettings: () => openPrivacyMock(),
      openHelp: () => openHelpMock(),
    },
  },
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

/** Стандартная проба: видео + аудио, три уровня качества. */
function videoProbe(over: Partial<ProbeResult> = {}): ProbeResult {
  return {
    title: "Тестовое видео",
    duration: 337,
    hasVideo: true,
    hasAudio: true,
    videoOptions: [
      { tier: "max", width: 1920, height: 1080, sizeBytes: 100_000_000 },
      { tier: "medium", width: 1280, height: 720, sizeBytes: 50_000_000 },
      { tier: "min", width: 640, height: 360, sizeBytes: 20_000_000 },
    ],
    audioOptions: ["high", "low"],
    audioSizes: { high: 1_837_500, low: 487_500 },
    previewUrl: "https://example.com/preview.jpg",
    thumbnailUrl: "https://example.com/thumb.jpg",
    ...over,
  };
}

/** Рендерит форму, вводит URL и запускает пробу. */
async function probeWith(result: ProbeResult) {
  probeMock.mockResolvedValue(result);
  render(<DownloadForm onSubmit={vi.fn()} />);
  // Ждём применения языка из настроек (до загрузки — язык из navigator)
  fireEvent.change(await screen.findByLabelText("Ссылка на видео"), {
    target: { value: "https://youtube.com/watch?v=test" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Получить метаданные" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  settingsGetMock.mockResolvedValue(SETTINGS);
});

afterEach(cleanup);

describe("DownloadForm", () => {
  it("успешная проба: метаданные и опции качества видны без краша (регрессия белого экрана)", async () => {
    await probeWith(videoProbe());
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
    // оценка размера появляется только после готовой пробы
    expect(screen.getByText(/95[.]4 МБ/)).toBeTruthy();
    expect(screen.getByText("Максимальное")).toBeTruthy();
    expect(screen.getByText("Среднее")).toBeTruthy();
    expect(screen.getByText("Минимальное")).toBeTruthy();
  });

  it("только аудио: проба переключает форму на аудио-вкладку", async () => {
    await probeWith(videoProbe({ hasVideo: false, videoOptions: [] }));
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
    const audioTab = screen.getByRole("radio", { name: "Аудио (MP3)" });
    // переключение вкладки делает reconcile-эффект после рендера — ждём
    await waitFor(() =>
      expect(audioTab.getAttribute("aria-checked")).toBe("true"),
    );
    expect(screen.getByText("Качество аудио")).toBeTruthy();
  });

  it("ошибка пробы: показывается сообщение об ошибке", async () => {
    probeMock.mockRejectedValue(new Error("probe_failed: Недоступно"));
    render(<DownloadForm onSubmit={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText("Ссылка на видео"), {
      target: { value: "https://youtube.com/watch?v=test" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Получить метаданные" }),
    );
    expect(await screen.findByText("Ошибка: Недоступно")).toBeTruthy();
  });

  it("ошибка cookies_failed: кнопка быстрого перехода к настройкам Full Disk Access", async () => {
    probeMock.mockRejectedValue(
      new Error("cookies_failed: Не удалось прочитать cookies"),
    );
    render(<DownloadForm onSubmit={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText("Ссылка на видео"), {
      target: { value: "https://youtube.com/watch?v=test" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Получить метаданные" }),
    );
    const btn = await screen.findByRole("button", {
      name: "Открыть настройки Full Disk Access…",
    });
    fireEvent.click(btn);
    expect(openPrivacyMock).toHaveBeenCalled();
    // рядом — ссылка на полную инструкцию по cookies
    fireEvent.click(screen.getByRole("button", { name: "Полная инструкция" }));
    expect(openHelpMock).toHaveBeenCalled();
  });

  it("превью: лучшая картинка показывается рядом с табами, не шире 40%", async () => {
    await probeWith(videoProbe());
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
    const img = screen.getByAltText("Превью видео: Тестовое видео");
    expect(img.getAttribute("src")).toBe("https://example.com/preview.jpg");
    // ширина ограничена 40% формы, высота — автоматическая
    expect(img.className).toContain("max-w-[40%]");
    expect(img.className).toContain("h-auto");
  });

  it("превью: фолбэк на thumbnail, если previewUrl нет", async () => {
    await probeWith(videoProbe({ previewUrl: null }));
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
    const img = screen.getByAltText("Превью видео: Тестовое видео");
    expect(img.getAttribute("src")).toBe("https://example.com/thumb.jpg");
  });

  it("превью: без картинок img не рендерится", async () => {
    await probeWith(videoProbe({ previewUrl: null, thumbnailUrl: null }));
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
    expect(screen.queryByAltText("Превью видео: Тестовое видео")).toBeNull();
  });

  it("превью: битая картинка прячется по onError", async () => {
    await probeWith(videoProbe());
    const img = await screen.findByAltText("Превью видео: Тестовое видео");
    fireEvent.error(img);
    expect((img as HTMLImageElement).style.display).toBe("none");
  });

  it("английский язык: строки формы переводятся по настройке language", async () => {
    settingsGetMock.mockResolvedValue({ ...SETTINGS, language: "en" });
    probeMock.mockResolvedValue(videoProbe());
    render(<DownloadForm onSubmit={vi.fn()} />);
    // до загрузки настроек форма может быть на языке navigator — ждём «en»
    fireEvent.change(await screen.findByLabelText("Video URL"), {
      target: { value: "https://youtube.com/watch?v=test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Fetch metadata" }));
    expect(await screen.findByText("Maximum")).toBeTruthy();
    expect(screen.getByText("Medium")).toBeTruthy();
    expect(screen.getByText("Minimum")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Audio (MP3)" })).toBeTruthy();
  });

  it("невалидная ссылка: inline-ошибка вместо молчания", async () => {
    render(<DownloadForm onSubmit={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText("Ссылка на видео"), {
      target: { value: "не ссылка" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Получить метаданные" }),
    );
    expect(await screen.findByText("Некорректная ссылка")).toBeTruthy();
    expect(probeMock).not.toHaveBeenCalled();
  });

  it("вставка ссылки запускает пробу автоматически", async () => {
    probeMock.mockResolvedValue(videoProbe());
    render(<DownloadForm onSubmit={vi.fn()} />);
    const input = await screen.findByLabelText("Ссылка на видео");
    fireEvent.paste(input, {
      clipboardData: {
        getData: () => "https://youtube.com/watch?v=test",
      } as unknown as DataTransfer,
    });
    fireEvent.change(input, {
      target: { value: "https://youtube.com/watch?v=test" },
    });
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
    expect(probeMock).toHaveBeenCalledWith("https://youtube.com/watch?v=test");
  });

  it("drag & drop ссылки заполняет поле и запускает пробу", async () => {
    probeMock.mockResolvedValue(videoProbe());
    const { container } = render(<DownloadForm onSubmit={vi.fn()} />);
    const input = await screen.findByLabelText("Ссылка на видео");
    const form = container.querySelector("form");
    fireEvent.drop(form!, {
      dataTransfer: {
        getData: (t: string) =>
          t === "text/plain" ? "https://youtube.com/watch?v=test" : "",
      } as unknown as DataTransfer,
    });
    expect((input as HTMLInputElement).value).toBe(
      "https://youtube.com/watch?v=test",
    );
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
  });

  it("«Скачать» до пробы запускает пробу, после — тост о постановке", async () => {
    probeMock.mockResolvedValue(videoProbe());
    render(<DownloadForm onSubmit={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText("Ссылка на видео"), {
      target: { value: "https://youtube.com/watch?v=test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Скачать" }));
    expect(await screen.findByText("Тестовое видео")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Скачать" }));
    expect(await screen.findByText("Задача добавлена в очередь")).toBeTruthy();
  });

  it("табы: стрелки переключают тип загрузки (radiogroup)", async () => {
    await probeWith(videoProbe());
    await screen.findByText("Тестовое видео");
    const videoTab = screen.getByRole("radio", { name: "Видео" });
    const audioTab = screen.getByRole("radio", { name: "Аудио (MP3)" });
    expect(videoTab.getAttribute("aria-checked")).toBe("true");
    videoTab.focus();
    fireEvent.keyDown(videoTab, { key: "ArrowRight" });
    await waitFor(() =>
      expect(audioTab.getAttribute("aria-checked")).toBe("true"),
    );
  });
});
