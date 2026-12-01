import { useEffect, useState, useRef, useCallback } from "react";
import type {
  CreateJobInput,
  VideoOption,
  VideoQuality,
  AudioQuality,
} from "@shared/types";
import { VIDEO_QUALITIES, AUDIO_QUALITIES } from "@shared/types";
import { formatDuration } from "@/lib/format";
import { reconcileFormWithProbe } from "@/lib/reconcileProbe";
import { errorMessage } from "@/lib/errors";
import { VIDEO_QUALITY_LABELS, AUDIO_QUALITY_LABELS } from "@/lib/labels";
import { useSettingsStore } from "@/stores/settings";
import { useProbe } from "@/hooks/useProbe";
import { useToast } from "@/hooks/useToast";
import Input from "./ui/Input";
import Button from "./ui/Button";
import Spinner from "./ui/Spinner";
import Toast from "./ui/Toast";
import { ContextMenu } from "./ContextMenu";
import { QualityOptionList, type QualityOption } from "./QualityOptionList";

/** Разрешение в пикселях: «1920×1080»; без данных — пустая строка. */
function formatResolution(opt: Pick<VideoOption, "width" | "height">): string {
  if (opt.height === null) return "";
  return opt.width !== null ? `${opt.width}×${opt.height}` : `${opt.height}p`;
}

interface DownloadFormProps {
  onSubmit: (input: CreateJobInput) => Promise<void> | void;
  onSubmitted?: () => void;
}

export default function DownloadForm({
  onSubmit,
  onSubmitted,
}: DownloadFormProps) {
  const settings = useSettingsStore();
  const { probe, run: runProbe, reset: resetProbe } = useProbe();
  const { toast, showToast, hideToast } = useToast();

  const [url, setUrl] = useState("");
  const [audioOnly, setAudioOnly] = useState(false);
  const [videoQuality, setVideoQuality] = useState<VideoQuality>("max");
  const [audioQuality, setAudioQuality] = useState<AudioQuality>("high");
  const [submitting, setSubmitting] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const prevUrlRef = useRef(url);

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
      resetProbe();
    }
  }, [url, resetProbe]);

  // Коррекция формы под доступные форматы (чистая логика — lib/reconcileProbe)
  useEffect(() => {
    if (probe.status !== "ready") return;
    const patch = reconcileFormWithProbe(probe.data, {
      audioOnly,
      videoQuality,
    });
    // null — форма уже согласована, правок не требуется
    if (!patch) return;
    if (patch.audioOnly !== undefined) setAudioOnly(patch.audioOnly);
    if (patch.videoQuality !== undefined) setVideoQuality(patch.videoQuality);
  }, [probe, audioOnly, videoQuality]);

  const handleProbe = async () => {
    if (!url || !/^https?:\/\//.test(url)) return;
    await runProbe(url);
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
      const selected = probe.data.videoOptions.find(
        (o) => o.tier === videoQuality,
      );
      await onSubmit({
        url,
        audioOnly,
        videoQuality,
        videoHeight: selected?.height ?? null,
        audioQuality,
      });
      setUrl("");
      resetProbe();
      onSubmitted?.();
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const closeCtxMenu = useCallback(() => setCtxMenu(null), []);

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

  // Превью ролика: лучшее изображение из thumbnails, фолбэк — thumbnail
  const previewSrc =
    probe.status === "ready"
      ? (probe.data.previewUrl ?? probe.data.thumbnailUrl)
      : null;

  const videoOptions: QualityOption<VideoQuality>[] = videoOpts.map((opt) => ({
    value: opt.tier,
    label: VIDEO_QUALITY_LABELS[opt.tier],
    hint: formatResolution(opt) || undefined,
    sizeBytes: opt.sizeBytes,
  }));
  const audioOptions: QualityOption<AudioQuality>[] = audioOpts.map((q) => ({
    value: q,
    label: AUDIO_QUALITY_LABELS[q],
    sizeBytes: probe.status === "ready" ? probe.data.audioSizes[q] : undefined,
  }));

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
            className="bg-accent enabled:hover:bg-accent-hover inline-flex h-[42px] items-center gap-2 rounded-lg px-4 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50"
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
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={closeCtxMenu}
          onPaste={handleCtxPaste}
          onClear={handleCtxClear}
        />
      )}

      {/* Статусы probe */}
      {(probe.status === "loading" ||
        (probe.status === "ready" && Boolean(probe.data.title)) ||
        probe.status === "failed" ||
        noFormats) && (
        <div className="flex flex-col gap-1">
          {probe.status === "loading" && (
            <div className="text-ink-3 flex items-center gap-2 text-sm">
              <Spinner size={14} className="text-ink-4" />
              <span>Получаем метаданные…</span>
            </div>
          )}
          {probe.status === "ready" && probe.data.title && (
            <p className="text-ink-2 text-sm">
              <span className="text-ink font-semibold">{probe.data.title}</span>
              {probe.data.duration !== null &&
                ` · ${formatDuration(probe.data.duration)}`}
            </p>
          )}
          {probe.status === "failed" && (
            <p className="text-danger text-sm">Ошибка: {probe.error}</p>
          )}
          {noFormats && (
            <p className="text-warn text-sm">Не удалось получить метаданные</p>
          )}
        </div>
      )}

      {/* Превью + табы: Видео / Аудио (MP3) */}
      {(previewSrc !== null || audioOpts.length > 0) && (
        <div className="flex items-start gap-4">
          {/* Превью ролика: не шире 40% формы, высота автоматическая */}
          {previewSrc !== null && (
            <img
              key={previewSrc}
              src={previewSrc}
              alt="Превью видео"
              className="h-auto max-w-[40%] rounded-lg"
              onError={(e) => {
                // битую картинку прячем — сломанная иконка выглядит хуже пустоты
                e.currentTarget.style.display = "none";
              }}
            />
          )}
          {audioOpts.length > 0 && (
            <div
              role="tablist"
              className={`border-line bg-surface-2 flex h-[42px] flex-1 rounded-lg border p-1 ${controlsDisabled ? "opacity-60" : ""}`}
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
                className={`flex flex-1 items-center justify-center rounded-md px-4 text-sm font-medium transition-all ${
                  !audioOnly
                    ? "bg-accent text-white shadow-sm"
                    : controlsDisabled
                      ? "text-ink-4 cursor-not-allowed"
                      : "text-ink-2 hover:bg-surface-3"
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
                className={`flex flex-1 items-center justify-center rounded-md px-4 text-sm font-medium transition-all ${
                  audioOnly
                    ? "bg-accent text-white shadow-sm"
                    : controlsDisabled
                      ? "text-ink-4 cursor-not-allowed"
                      : "text-ink-2 hover:bg-surface-3"
                }`}
              >
                Аудио (MP3)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Список качества видео — с размерами */}
      {!audioOnly && videoOpts.length > 0 && (
        <QualityOptionList
          legend="Качество видео"
          name="vq"
          options={videoOptions}
          selected={videoQuality}
          disabled={controlsDisabled}
          disabledToast={disabledToast}
          onSelect={(v) => setVideoQuality(v)}
        />
      )}

      {/* Видео без аудиодорожки: скачать со звуком невозможно */}
      {!audioOnly &&
        probe.status === "ready" &&
        probe.data.hasVideo &&
        !probe.data.hasAudio && (
          <p className="text-warn text-sm">
            У ролика нет аудиодорожки — файл будет без звука
          </p>
        )}

      {/* Список качества аудио */}
      {audioOnly && audioOpts.length > 0 && (
        <QualityOptionList
          legend="Качество аудио"
          name="aq"
          options={audioOptions}
          selected={audioQuality}
          disabled={controlsDisabled}
          disabledToast={disabledToast}
          onSelect={(v) => setAudioQuality(v)}
        />
      )}

      {/* Кнопка скачивания: визуально заблокирована до готовности probe, но кликабельна (Toast с объяснением) */}
      <Button type="submit" loading={submitting} blocked={controlsDisabled}>
        Скачать
      </Button>

      <Toast message={toast} onClose={hideToast} />
    </form>
  );
}
