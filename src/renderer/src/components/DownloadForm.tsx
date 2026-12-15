import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import type {
  CreateJobInput,
  CreateJobsInput,
  PlaylistProbeResult,
  VideoOption,
  VideoQuality,
  AudioQuality,
} from "@shared/types";
import { VIDEO_QUALITIES, AUDIO_QUALITIES } from "@shared/types";
import { formatDuration } from "@/lib/format";
import { reconcileFormWithProbe } from "@/lib/reconcileProbe";
import { errorMessage } from "@/lib/errors";
import { ipc } from "@/lib/ipc";
import { useSettingsStore } from "@/stores/settings";
import { useJobsStore } from "@/stores/jobs";
import { useMessages } from "@/hooks/useMessages";
import { useProbe } from "@/hooks/useProbe";
import { useToast } from "@/hooks/useToast";
import Input from "./ui/Input";
import Button from "./ui/Button";
import Spinner from "./ui/Spinner";
import Toast from "./ui/Toast";
import { ContextMenu } from "./ContextMenu";
import { PlaylistPanel } from "./PlaylistPanel";
import { QualityOptionList, type QualityOption } from "./QualityOptionList";

/** Разрешение в пикселях: «1920×1080»; без данных — пустая строка. */
function formatResolution(opt: Pick<VideoOption, "width" | "height">): string {
  if (opt.height === null) return "";
  return opt.width !== null ? `${opt.width}×${opt.height}` : `${opt.height}p`;
}

/** Ссылка считается валидной, если это http(s)-URL. */
const URL_RE = /^https?:\/\//;

interface DownloadFormProps {
  onSubmit: (input: CreateJobInput) => Promise<void> | void;
  /** Разворачивает плейлист в N задач (jobs:createMany). */
  onSubmitMany: (input: CreateJobsInput) => Promise<unknown> | void;
  onSubmitted?: () => void;
}

export default function DownloadForm({
  onSubmit,
  onSubmitMany,
  onSubmitted,
}: DownloadFormProps) {
  const settings = useSettingsStore();
  const m = useMessages();
  const { probe, run: runProbe, reset: resetProbe } = useProbe();
  const { toast, showToast, hideToast } = useToast();
  // Задачи — для дедупа элементов плейлиста («Уже добавлен»)
  const jobs = useJobsStore((s) => s.jobs);
  const duplicates = useMemo(() => new Set(jobs.map((j) => j.url)), [jobs]);

  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [audioOnly, setAudioOnly] = useState(false);
  const [videoQuality, setVideoQuality] = useState<VideoQuality>("max");
  const [audioQuality, setAudioQuality] = useState<AudioQuality>("high");
  const [submitting, setSubmitting] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Выбранные id элементов плейлиста. */
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  /** Последняя проба-плейлист (для переключателя «Это видео / Весь плейлист»). */
  const [lastPlaylist, setLastPlaylist] = useState<PlaylistProbeResult | null>(
    null,
  );
  /** Режим для watch?v=…&list=…: качать плейлист или только это видео. */
  const [playlistMode, setPlaylistMode] = useState<"playlist" | "video">(
    "playlist",
  );
  /** Проба, для которой уже инициализирован выбор (сбрасывается при перепробе). */
  const initializedProbeRef = useRef<unknown>(null);
  const prevUrlRef = useRef(url);
  const urlInputRef = useRef<HTMLInputElement>(null);
  /** Автопроба после вставки ссылки (срабатывает после применения значения). */
  const autoProbeRef = useRef(false);
  const dragCounterRef = useRef(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const disabledToast = () =>
    showToast(submitting ? m.form.toastBusy : m.form.toastNeedProbe);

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
      setLastPlaylist(null);
      setPlaylistMode("playlist");
      setSelectedIds(new Set());
      initializedProbeRef.current = null;
    }
  }, [url, resetProbe]);

  // Проба-плейлист: запоминаем состав и выбираем все недублированные
  // элементы (выбор сбрасывается только при перепробе — «Обновить»)
  useEffect(() => {
    if (probe.status !== "ready" || probe.data.kind !== "playlist") return;
    if (initializedProbeRef.current === probe.data) return;
    initializedProbeRef.current = probe.data;
    setLastPlaylist(probe.data);
    setPlaylistMode("playlist");
    setSelectedIds(
      new Set(
        probe.data.entries
          .filter((e) => !duplicates.has(e.url))
          .map((e) => e.id),
      ),
    );
  }, [probe, duplicates]);

  // Коррекция формы под доступные форматы (чистая логика — lib/reconcileProbe);
  // для плейлиста форматы не резолвятся — уровни применяются как cap
  useEffect(() => {
    if (probe.status !== "ready" || probe.data.kind !== "video") return;
    const patch = reconcileFormWithProbe(probe.data, {
      audioOnly,
      videoQuality,
    });
    // null — форма уже согласована, правок не требуется
    if (!patch) return;
    if (patch.audioOnly !== undefined) setAudioOnly(patch.audioOnly);
    if (patch.videoQuality !== undefined) setVideoQuality(patch.videoQuality);
  }, [probe, audioOnly, videoQuality]);

  // Автопроба по вставке: событие paste приходит ДО onChange, поэтому
  // запускаем пробу эффектом после применения нового значения (см. handlePaste)
  useEffect(() => {
    if (!autoProbeRef.current) return;
    autoProbeRef.current = false;
    if (URL_RE.test(url)) void runProbe(url);
  }, [url, runProbe]);

  const handleProbe = async () => {
    if (!url) return;
    if (!URL_RE.test(url)) {
      setUrlError(m.form.invalidUrl);
      return;
    }
    setUrlError(null);
    await runProbe(url);
  };

  /**
   * Переключение «Весь плейлист / Это видео» (watch?v=…&list=…):
   * перезапуск пробы — для одиночного видео с --no-playlist.
   */
  const switchPlaylistMode = (mode: "playlist" | "video") => {
    if (mode === playlistMode) return;
    if (controlsDisabled) {
      disabledToast();
      return;
    }
    setPlaylistMode(mode);
    void runProbe(url, mode === "video");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) {
      disabledToast();
      return;
    }
    if (!URL_RE.test(url)) {
      setUrlError(m.form.invalidUrl);
      return;
    }
    // Enter по полю / «Скачать» до готовности пробы — запускаем пробу сами
    if (probe.status !== "ready") {
      if (probe.status !== "loading") await runProbe(url);
      return;
    }
    if (submitting) {
      disabledToast();
      return;
    }
    const media = probe.data;
    setSubmitting(true);
    try {
      if (media.kind === "playlist" && playlistMode === "playlist") {
        // Плейлист: N задач, каждая — одиночный ролик (с дедупом)
        const entries = media.entries.filter(
          (e) => selectedIds.has(e.id) && !duplicates.has(e.url),
        );
        if (entries.length === 0) {
          showToast(m.playlist.empty);
          return;
        }
        await onSubmitMany({
          playlistTitle: media.title || "Playlist",
          entries: entries.map((e) => ({
            url: e.url,
            title: e.title,
            duration: e.duration,
          })),
          audioOnly,
          videoQuality,
          videoHeight: null,
          audioQuality,
        });
        showToast(m.playlist.added(entries.length));
      } else {
        const selected =
          media.kind === "video"
            ? media.videoOptions.find((o) => o.tier === videoQuality)
            : undefined;
        await onSubmit({
          url,
          audioOnly,
          videoQuality,
          videoHeight: selected?.height ?? null,
          audioQuality,
        });
        showToast(m.form.added);
      }
      setUrl("");
      resetProbe();
      setLastPlaylist(null);
      setPlaylistMode("playlist");
      setSelectedIds(new Set());
      initializedProbeRef.current = null;
      onSubmitted?.();
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const closeCtxMenu = useCallback(() => setCtxMenu(null), []);
  /** Вернуть фокус в поле ссылки (Escape/Tab в контекстном меню). */
  const restoreFocus = useCallback(() => urlInputRef.current?.focus(), []);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setCtxMenu({ x: e.clientX, y: e.clientY });
  };

  // Вставка ссылки в поле — сразу проба метаданных (без лишнего клика)
  const handlePaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData("text").trim();
    if (URL_RE.test(text)) autoProbeRef.current = true;
  };

  /* Drag & drop ссылки в форму: заполняем поле и запускаем пробу */
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    setDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // иначе drop не сработает
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setDragging(false);
    const raw =
      e.dataTransfer.getData("text/uri-list") ||
      e.dataTransfer.getData("text/plain");
    const dropped = raw
      .split("\n")
      .map((s) => s.trim())
      .find((s) => URL_RE.test(s));
    if (!dropped || dropped === url) return;
    setUrlError(null);
    setUrl(dropped);
    autoProbeRef.current = true;
  };

  /* Табы «Видео / Аудио» — radiogroup с roving tabindex (как ThemeToggle) */
  const selectTab = (audio: boolean) => {
    if (controlsDisabled) {
      disabledToast();
      return;
    }
    setAudioOnly(audio);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown")
      next = index === 0 ? 1 : 0;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = index === 1 ? 0 : 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 1;
    if (next === null) return;
    e.preventDefault();
    if (controlsDisabled) {
      disabledToast();
      return;
    }
    setAudioOnly(next === 1);
    tabRefs.current[next]?.focus();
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

  // Видео-проба (одиночное видео); для плейлиста форматы не резолвятся —
  // уровни качества работают как cap (см. buildYtdlpArgs / LEGACY_TIER_CAP)
  const videoProbe =
    probe.status === "ready" && probe.data.kind === "video" ? probe.data : null;
  const playlistProbe =
    probe.status === "ready" && probe.data.kind === "playlist"
      ? probe.data
      : null;
  /** Качаем весь плейлист, а не «это видео» — панель состава видна. */
  const playlistActive = playlistProbe !== null && playlistMode === "playlist";
  /** Сколько элементов реально уйдёт в очередь (выбрано и не дубль). */
  const selectedCount = playlistProbe
    ? playlistProbe.entries.filter(
        (e) => selectedIds.has(e.id) && !duplicates.has(e.url),
      ).length
    : 0;

  // Опции видео: при готовой пробе — резолвленные уровни (разрешение + размер),
  // иначе — заглушки уровней без данных (graceful degradation)
  const videoOpts: VideoOption[] = videoProbe
    ? videoProbe.videoOptions
    : VIDEO_QUALITIES.map((tier) => ({
        tier,
        width: null,
        height: null,
        sizeBytes: null,
      }));
  const audioOpts: AudioQuality[] = videoProbe
    ? videoProbe.audioOptions
    : [...AUDIO_QUALITIES];
  const noFormats =
    videoProbe !== null && videoOpts.length === 0 && audioOpts.length === 0;
  const controlsDisabled = probe.status !== "ready" || submitting;

  // Превью ролика: лучшее изображение из thumbnails, фолбэк — thumbnail
  const previewSrc = videoProbe
    ? (videoProbe.previewUrl ?? videoProbe.thumbnailUrl)
    : null;
  // Название для alt-текста превью (сужение типа рядом с previewSrc)
  const previewTitle = videoProbe ? videoProbe.title : "";

  const videoOptions: QualityOption<VideoQuality>[] = videoOpts.map((opt) => ({
    value: opt.tier,
    label: m.labels.videoQuality[opt.tier],
    hint: formatResolution(opt) || undefined,
    sizeBytes: opt.sizeBytes,
  }));
  const audioOptions: QualityOption<AudioQuality>[] = audioOpts.map((q) => ({
    value: q,
    label: m.labels.audioQuality[q],
    sizeBytes: videoProbe ? videoProbe.audioSizes[q] : undefined,
  }));

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={probe.status === "loading" || submitting}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex flex-col gap-4 ${dragging ? "ring-accent ring-offset-page rounded-xl ring-2 ring-offset-2" : ""}`}
    >
      {/* Строка: Input + кнопка метаданных */}
      <div className="flex gap-2">
        <div className="flex-1" onContextMenu={handleContextMenu}>
          <Input
            ref={urlInputRef}
            id="url"
            label={m.form.urlLabel}
            placeholder="https://youtube.com/watch?v=..."
            value={url}
            error={urlError ?? undefined}
            onChange={(e) => {
              if (urlError) setUrlError(null);
              setUrl(e.target.value);
            }}
            onPaste={handlePaste}
          />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={handleProbe}
            disabled={!url || probe.status === "loading"}
            className="bg-accent-solid enabled:hover:bg-accent-solid-hover inline-flex h-[42px] items-center gap-2 rounded-lg px-4 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            {probe.status === "loading" && (
              <Spinner size={14} className="text-white" />
            )}
            {probe.status === "idle" && m.form.probeFetch}
            {probe.status === "loading" && m.form.probeAnalyzing}
            {probe.status === "ready" && m.form.probeRefresh}
            {probe.status === "failed" && m.form.probeRetry}
          </button>
        </div>
      </div>

      {/* Контекстное меню */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={closeCtxMenu}
          returnFocus={restoreFocus}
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
            <div
              role="status"
              className="text-ink-3 flex items-center gap-2 text-sm"
            >
              <Spinner size={14} className="text-ink-4" />
              <span>{m.form.fetchingMetadata}</span>
            </div>
          )}
          {videoProbe && videoProbe.title && (
            <p className="text-ink-2 text-sm">
              <span className="text-ink font-semibold">{videoProbe.title}</span>
              {videoProbe.duration !== null &&
                ` · ${formatDuration(videoProbe.duration)}`}
            </p>
          )}
          {probe.status === "failed" && (
            <div role="alert" className="text-danger text-sm">
              <p>{m.form.error(probe.error)}</p>
              {/* TCC-блокировка данных браузера — быстрый переход к решению */}
              {probe.code === "cookies_failed" && (
                <div className="mt-1 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void ipc.app.openPrivacySettings()}
                    className="text-accent hover:text-accent-hover cursor-pointer text-xs underline-offset-2 hover:underline"
                  >
                    {m.cookies.openSettings}
                  </button>
                  <button
                    type="button"
                    onClick={() => void ipc.app.openHelp()}
                    className="text-accent hover:text-accent-hover cursor-pointer text-xs underline-offset-2 hover:underline"
                  >
                    {m.cookies.helpAction}
                  </button>
                </div>
              )}
            </div>
          )}
          {noFormats && (
            <p role="status" className="text-warn text-sm">
              {m.form.metadataFailed}
            </p>
          )}
        </div>
      )}

      {/* Переключатель для watch?v=…&list=…: весь плейлист или это видео */}
      {lastPlaylist?.hasSingleVideo && (
        <div
          role="radiogroup"
          aria-label={m.playlist.modeLabel}
          className={`border-line bg-surface-2 flex h-[42px] rounded-lg border p-1 ${controlsDisabled ? "opacity-60" : ""}`}
        >
          {(["playlist", "video"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={playlistMode === mode}
              aria-disabled={controlsDisabled || undefined}
              tabIndex={playlistMode === mode ? 0 : -1}
              onClick={() => switchPlaylistMode(mode)}
              onKeyDown={(e) => {
                if (
                  e.key === "ArrowLeft" ||
                  e.key === "ArrowRight" ||
                  e.key === "ArrowUp" ||
                  e.key === "ArrowDown"
                ) {
                  e.preventDefault();
                  switchPlaylistMode(
                    playlistMode === "playlist" ? "video" : "playlist",
                  );
                }
              }}
              className={`flex flex-1 items-center justify-center rounded-md px-4 text-sm font-medium transition-all ${
                playlistMode === mode
                  ? "bg-accent-solid text-white shadow-sm"
                  : controlsDisabled
                    ? "text-ink-4 cursor-not-allowed"
                    : "text-ink-2 hover:bg-surface-3"
              }`}
            >
              {mode === "playlist"
                ? m.playlist.modePlaylist
                : m.playlist.modeVideo}
            </button>
          ))}
        </div>
      )}

      {/* Состав плейлиста: чекбоксы, дедуп, «выбрать все / снять все» */}
      {playlistActive && playlistProbe && (
        <PlaylistPanel
          playlist={playlistProbe}
          selected={selectedIds}
          duplicates={duplicates}
          disabled={controlsDisabled}
          disabledToast={disabledToast}
          onToggle={(id) =>
            setSelectedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            })
          }
          onSelectAll={() =>
            setSelectedIds(new Set(playlistProbe.entries.map((e) => e.id)))
          }
          onSelectNone={() => setSelectedIds(new Set())}
        />
      )}

      {/* Превью + табы: Видео / Аудио (MP3) */}
      {playlistActive || previewSrc !== null || audioOpts.length > 0 ? (
        <div className="flex items-start gap-4">
          {/* Превью ролика: не шире 40% формы, высота автоматическая */}
          {!playlistActive && previewSrc !== null && (
            <img
              key={previewSrc}
              src={previewSrc}
              alt={m.form.previewAlt(previewTitle)}
              className="h-auto max-w-[40%] rounded-lg"
              onError={(e) => {
                // битую картинку прячем — сломанная иконка выглядит хуже пустоты
                e.currentTarget.style.display = "none";
              }}
            />
          )}
          {audioOpts.length > 0 && (
            <div
              role="radiogroup"
              aria-label={m.form.typeLabel}
              className={`border-line bg-surface-2 flex h-[42px] flex-1 rounded-lg border p-1 ${controlsDisabled ? "opacity-60" : ""}`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={!audioOnly}
                aria-disabled={controlsDisabled || undefined}
                tabIndex={!audioOnly ? 0 : -1}
                ref={(el) => {
                  tabRefs.current[0] = el;
                }}
                onClick={() => selectTab(false)}
                onKeyDown={(e) => handleTabKeyDown(e, 0)}
                className={`flex flex-1 items-center justify-center rounded-md px-4 text-sm font-medium transition-all ${
                  !audioOnly
                    ? "bg-accent-solid text-white shadow-sm"
                    : controlsDisabled
                      ? "text-ink-4 cursor-not-allowed"
                      : "text-ink-2 hover:bg-surface-3"
                }`}
              >
                {m.form.tabVideo}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={audioOnly}
                aria-disabled={controlsDisabled || undefined}
                tabIndex={audioOnly ? 0 : -1}
                ref={(el) => {
                  tabRefs.current[1] = el;
                }}
                onClick={() => selectTab(true)}
                onKeyDown={(e) => handleTabKeyDown(e, 1)}
                className={`flex flex-1 items-center justify-center rounded-md px-4 text-sm font-medium transition-all ${
                  audioOnly
                    ? "bg-accent-solid text-white shadow-sm"
                    : controlsDisabled
                      ? "text-ink-4 cursor-not-allowed"
                      : "text-ink-2 hover:bg-surface-3"
                }`}
              >
                {m.form.tabAudio}
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* Список качества видео — с размерами */}
      {!audioOnly && videoOpts.length > 0 && (
        <QualityOptionList
          legend={m.form.videoQualityLegend}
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
        videoProbe &&
        videoProbe.hasVideo &&
        !videoProbe.hasAudio && (
          <p className="text-warn text-sm">{m.form.noAudioTrack}</p>
        )}

      {/* Список качества аудио */}
      {audioOnly && audioOpts.length > 0 && (
        <QualityOptionList
          legend={m.form.audioQualityLegend}
          name="aq"
          options={audioOptions}
          selected={audioQuality}
          disabled={controlsDisabled}
          disabledToast={disabledToast}
          onSelect={(v) => setAudioQuality(v)}
        />
      )}

      {/* Большой плейлист: предупреждаем о числе задач заранее */}
      {playlistActive && selectedCount > 100 && (
        <p className="text-warn text-sm">
          {m.playlist.largeWarning(selectedCount)}
        </p>
      )}

      {/* Кнопка скачивания: визуально заблокирована до готовности probe, но кликабельна (Toast с объяснением) */}
      <Button type="submit" loading={submitting} blocked={controlsDisabled}>
        {playlistActive
          ? audioOnly
            ? m.playlist.submitAudio(selectedCount)
            : m.playlist.submitVideo(selectedCount)
          : m.form.submit}
      </Button>

      <Toast message={toast} onClose={hideToast} />
    </form>
  );
}
