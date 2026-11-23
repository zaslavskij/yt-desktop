import { useEffect, useState, useRef } from "react";
import type {
  ProbeResult,
  VideoOption,
  VideoQuality,
  AudioQuality,
} from "@shared/types";
import { VIDEO_QUALITIES, AUDIO_QUALITIES } from "@shared/types";
import { ipc, formatBytes, formatDuration } from "@/lib/ipc";
import { useSettingsStore } from "@/stores/settings";
import Input from "./ui/Input";
import Button from "./ui/Button";
import Spinner from "./ui/Spinner";
import Toast from "./ui/Toast";

type ProbeState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: ProbeResult }
  | { status: "failed"; error: string };

const VIDEO_LABELS: Record<VideoQuality, string> = {
  max: "Максимальное",
  medium: "Среднее",
  min: "Минимальное",
};
const AUDIO_LABELS: Record<AudioQuality, string> = {
  high: "Высокое",
  low: "Низкое",
};

/** Разрешение в пикселях: «1920×1080»; без данных — пустая строка. */
function formatResolution(opt: Pick<VideoOption, "width" | "height">): string {
  if (opt.height === null) return "";
  return opt.width !== null ? `${opt.width}×${opt.height}` : `${opt.height}p`;
}

interface DownloadFormProps {
  onSubmit: (
    url: string,
    audioOnly: boolean,
    videoQuality: VideoQuality,
    videoHeight: number | null,
    audioQuality: AudioQuality,
  ) => Promise<void>;
  onSubmitted?: () => void;
}

export default function DownloadForm({
  onSubmit,
  onSubmitted,
}: DownloadFormProps) {
  const settings = useSettingsStore();
  const [url, setUrl] = useState("");
  const [audioOnly, setAudioOnly] = useState(false);
  const [videoQuality, setVideoQuality] = useState<VideoQuality>("max");
  const [audioQuality, setAudioQuality] = useState<AudioQuality>("high");
  const [probe, setProbe] = useState<ProbeState>({ status: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const prevUrlRef = useRef(url);
  const ctxMenuRef = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const showToast = (msg: string) => {
    clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  };
  const disabledToast = () =>
    showToast(
      submitting
        ? "Дождитесь завершения текущей загрузки"
        : "Укажите ссылку и нажмите «Получить метаданные»",
    );

  // load — стабильный action zustand, эффект выполняется один раз
  const loadSettings = settings.load;
  useEffect(() => {
    loadSettings();
  }, [loadSettings]);
  useEffect(() => {
    setAudioOnly(settings.audioOnly);
  }, [settings.audioOnly]);

  // Сброс probe при изменении URL (только после ready/failed)
  useEffect(() => {
    if (prevUrlRef.current !== url) {
      prevUrlRef.current = url;
      setProbe((p) =>
        p.status === "ready" || p.status === "failed" ? { status: "idle" } : p,
      );
    }
  }, [url]);

  // Закрытие контекстного меню по клику / Escape
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu]);

  // Коррекция audioOnly под доступные форматы
  useEffect(() => {
    if (probe.status !== "ready") return;
    const { videoOptions, audioOptions } = probe.data;
    if (videoOptions.length === 0 && audioOptions.length > 0 && !audioOnly)
      setAudioOnly(true);
    if (audioOptions.length === 0 && videoOptions.length > 0 && audioOnly)
      setAudioOnly(false);
    if (
      !audioOnly &&
      videoOptions.length > 0 &&
      !videoOptions.some((o) => o.tier === videoQuality)
    )
      setVideoQuality(videoOptions[0].tier);
  }, [probe, audioOnly, videoQuality]);

  const handleProbe = async () => {
    if (!url || !/^https?:\/\//.test(url)) return;
    setProbe({ status: "loading" });
    try {
      const data = await ipc.jobs.probe(url);
      setProbe({ status: "ready", data });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Неизвестная ошибка";
      setProbe({ status: "failed", error: msg });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url || probe.status !== "ready") {
      disabledToast();
      return;
    }
    if (submitting) {
      disabledToast();
      return;
    }
    setSubmitting(true);
    try {
      const selected =
        probe.status === "ready"
          ? probe.data.videoOptions.find((o) => o.tier === videoQuality)
          : undefined;
      await onSubmit(
        url,
        audioOnly,
        videoQuality,
        selected?.height ?? null,
        audioQuality,
      );
      setUrl("");
      setProbe({ status: "idle" });
      onSubmitted?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setCtxMenu({ x: e.clientX, y: e.clientY });
  };

  const handleCtxPaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(text);
    } catch {
      /* clipboard blocked */
    }
    setCtxMenu(null);
  };

  const handleCtxClear = () => {
    setUrl("");
    setCtxMenu(null);
  };

  // Опции видео: при готовой пробе — резолвленные уровни (разрешение + размер),
  // иначе — заглушки уровней без данных (graceful degradation)
  const videoOpts: VideoOption[] =
    probe.status === "ready"
      ? probe.data.videoOptions
      : VIDEO_QUALITIES.map((tier) => ({
          tier,
          width: null,
          height: null,
          sizeBytes: null,
        }));
  const audioOpts: AudioQuality[] =
    probe.status === "ready" ? probe.data.audioOptions : [...AUDIO_QUALITIES];
  const noFormats =
    probe.status === "ready" &&
    videoOpts.length === 0 &&
    audioOpts.length === 0;
  const controlsDisabled = probe.status !== "ready" || submitting;
  const cursorClass = controlsDisabled ? "cursor-not-allowed" : "";
  const disabledInputClass = controlsDisabled ? "opacity-60" : "";

  const optionClass = (selected: boolean) => {
    if (controlsDisabled)
      return "cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400";
    return `cursor-pointer border-gray-200 hover:border-blue-300 hover:bg-blue-50 ${selected ? "border-blue-400 bg-blue-50" : ""}`;
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {/* Строка: Input + кнопка метаданных */}
      <div className="flex gap-2">
        <div className="flex-1" onContextMenu={handleContextMenu}>
          <Input
            id="url"
            label="Ссылка на видео"
            placeholder="https://youtube.com/watch?v=..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={handleProbe}
            disabled={!url || probe.status === "loading"}
            className="inline-flex h-[42px] items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors enabled:hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {probe.status === "loading" && (
              <Spinner size={14} className="text-white" />
            )}
            {probe.status === "idle" && "Получить метаданные"}
            {probe.status === "loading" && "Анализ…"}
            {probe.status === "ready" && "Обновить"}
            {probe.status === "failed" && "Повторить"}
          </button>
        </div>
      </div>

      {/* Контекстное меню */}
      {ctxMenu && (
        <div
          ref={ctxMenuRef}
          className="fixed z-50 min-w-[140px] rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
        >
          <button
            type="button"
            onClick={handleCtxPaste}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="8" y="2" width="8" height="4" rx="1" />
              <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
            </svg>
            Вставить
          </button>
          <button
            type="button"
            onClick={handleCtxClear}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
              <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
            </svg>
            Очистить
          </button>
        </div>
      )}

      {/* Статусы probe */}
      {(probe.status === "loading" ||
        (probe.status === "ready" && Boolean(probe.data.title)) ||
        probe.status === "failed" ||
        noFormats) && (
        <div className="flex flex-col gap-1">
          {probe.status === "loading" && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Spinner size={14} className="text-gray-400" />
              <span>Получаем метаданные…</span>
            </div>
          )}
          {probe.status === "ready" && probe.data.title && (
            <p className="text-sm text-gray-600">
              <span className="font-semibold text-gray-900">
                {probe.data.title}
              </span>
              {probe.data.duration !== null &&
                ` · ${formatDuration(probe.data.duration)}`}
            </p>
          )}
          {probe.status === "failed" && (
            <p className="text-sm text-red-600">Ошибка: {probe.error}</p>
          )}
          {noFormats && (
            <p className="text-sm text-amber-700">
              Не удалось получить метаданные
            </p>
          )}
        </div>
      )}

      {/* Табы: Видео / Аудио (MP3) */}
      {audioOpts.length > 0 && (
        <div
          role="tablist"
          className={`flex rounded-lg border border-gray-200 bg-gray-50 p-1 ${disabledInputClass}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={!audioOnly}
            onClick={() => {
              if (controlsDisabled) {
                disabledToast();
                return;
              }
              setAudioOnly(false);
            }}
            className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-all ${
              !audioOnly
                ? "bg-blue-600 text-white shadow-sm"
                : controlsDisabled
                  ? "cursor-not-allowed text-gray-400"
                  : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            Видео
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={audioOnly}
            onClick={() => {
              if (controlsDisabled) {
                disabledToast();
                return;
              }
              setAudioOnly(true);
            }}
            className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-all ${
              audioOnly
                ? "bg-blue-600 text-white shadow-sm"
                : controlsDisabled
                  ? "cursor-not-allowed text-gray-400"
                  : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            Аудио (MP3)
          </button>
        </div>
      )}

      {/* Список качества видео — с размерами */}
      {!audioOnly && videoOpts.length > 0 && (
        <fieldset className={`flex flex-col gap-2 ${disabledInputClass}`}>
          <legend
            className={`text-sm font-medium text-gray-700 ${cursorClass}`}
          >
            Качество видео
          </legend>
          {videoOpts.map((opt) => {
            const resolution = formatResolution(opt);
            return (
              <label
                key={opt.tier}
                onClick={(e) => {
                  if (controlsDisabled) {
                    e.preventDefault();
                    disabledToast();
                  }
                }}
                className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm transition-all ${optionClass(videoQuality === opt.tier)}`}
              >
                <input
                  type="radio"
                  name="vq"
                  value={opt.tier}
                  checked={videoQuality === opt.tier}
                  onChange={() => setVideoQuality(opt.tier)}
                  disabled={controlsDisabled}
                  className="h-4 w-4 border-gray-300"
                />
                <span>{VIDEO_LABELS[opt.tier]}</span>
                {resolution !== "" && (
                  <span className="text-gray-500">· {resolution}</span>
                )}
                {opt.sizeBytes !== null && (
                  <span className="ml-auto text-sm font-medium text-gray-600">
                    ~{formatBytes(opt.sizeBytes)}
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>
      )}

      {/* Видео без аудиодорожки: скачать со звуком невозможно */}
      {!audioOnly &&
        probe.status === "ready" &&
        probe.data.hasVideo &&
        !probe.data.hasAudio && (
          <p className="text-sm text-amber-700">
            У ролика нет аудиодорожки — файл будет без звука
          </p>
        )}

      {/* Список качества аудио */}
      {audioOnly && audioOpts.length > 0 && (
        <fieldset className={`flex flex-col gap-2 ${disabledInputClass}`}>
          <legend
            className={`text-sm font-medium text-gray-700 ${cursorClass}`}
          >
            Качество аудио
          </legend>
          {audioOpts.map((q) => {
            const size =
              probe.status === "ready" ? probe.data.audioSizes[q] : undefined;
            return (
              <label
                key={q}
                onClick={(e) => {
                  if (controlsDisabled) {
                    e.preventDefault();
                    disabledToast();
                  }
                }}
                className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm transition-all ${optionClass(audioQuality === q)}`}
              >
                <input
                  type="radio"
                  name="aq"
                  value={q}
                  checked={audioQuality === q}
                  onChange={() => setAudioQuality(q)}
                  disabled={controlsDisabled}
                  className="h-4 w-4 border-gray-300"
                />
                <span>{AUDIO_LABELS[q]}</span>
                {size !== undefined && (
                  <span className="ml-2 text-sm font-medium text-gray-600">
                    ~{formatBytes(size)}
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>
      )}

      {/* Кнопка скачивания: визуально заблокирована до готовности probe, но кликабельна (Toast с объяснением) */}
      <Button type="submit" loading={submitting} blocked={controlsDisabled}>
        Скачать
      </Button>

      <Toast message={toast} onClose={() => setToast(null)} />
    </form>
  );
}
