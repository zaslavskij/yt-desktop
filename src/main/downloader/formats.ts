/** Чистая логика выбора форматов yt-dlp (порт из yt-downloader). */

export const VIDEO_QUALITIES = ["best", "1080p", "720p"] as const;
export type VideoQuality = (typeof VIDEO_QUALITIES)[number];

export const AUDIO_QUALITIES = ["high", "low"] as const;
export type AudioQuality = (typeof AUDIO_QUALITIES)[number];

export type ProbeResult = {
  title: string;
  duration: number | null;
  maxHeight: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
  videoOptions: VideoQuality[];
  audioOptions: AudioQuality[];
  /** Оценка размера файла (байты) для каждого видео-качества. */
  videoSizes: Partial<Record<VideoQuality, number>>;
  /** Оценка размера файла (байты) для каждого аудио-качества. */
  audioSizes: Partial<Record<AudioQuality, number>>;
};

type RawFormat = {
  format_id?: string;
  vcodec?: string | null;
  acodec?: string | null;
  height?: number | null;
  protocol?: string | null;
  format_note?: string | null;
  ext?: string | null;
  filesize?: number | null;
  filesize_approx?: number | null;
  tbr?: number | null;
};

type RawInfo = {
  title?: string | null;
  duration?: number | null;
  formats?: RawFormat[] | null;
};

function isStoryboard(f: RawFormat): boolean {
  return (
    f.protocol === "mhtml" ||
    f.vcodec === "images" ||
    f.format_note === "storyboard"
  );
}

/** Оценка размера формата: filesize → filesize_approx → tbr × duration. */
function estimateSize(f: RawFormat, duration: number | null): number | null {
  if (typeof f.filesize === "number" && f.filesize > 0) return f.filesize;
  if (typeof f.filesize_approx === "number" && f.filesize_approx > 0)
    return f.filesize_approx;
  if (
    typeof f.tbr === "number" &&
    f.tbr > 0 &&
    typeof duration === "number" &&
    duration > 0
  ) {
    return Math.round(f.tbr * 125 * duration); // kbps × 125 = bytes/s
  }
  return null;
}

/**
 * Выбирает лучший формат по критерию: prefer mp4, then max height, then max size.
 * Для видео-only потоков: исключаем форматы с acodec !== 'none' (прогрессивные).
 * Для аудио: исключаем storyboards и видео-only.
 */
function pickBestVideo(
  formats: RawFormat[],
  cap: number | null,
  duration: number | null,
): { size: number | null } {
  const videoOnly = formats.filter(
    (f) =>
      typeof f.vcodec === "string" &&
      f.vcodec !== "none" &&
      f.acodec === "none",
  );
  const capped =
    cap === null
      ? videoOnly
      : videoOnly.filter(
          (f) => typeof f.height === "number" && f.height <= cap,
        );
  if (capped.length === 0) return { size: null };

  // Сортируем: mp4 предпочтительнее, затем по высоте, затем по размеру
  const sorted = [...capped].sort((a, b) => {
    const aMp4 = a.ext === "mp4" ? 1 : 0;
    const bMp4 = b.ext === "mp4" ? 1 : 0;
    if (aMp4 !== bMp4) return bMp4 - aMp4;
    const aH = a.height ?? 0;
    const bH = b.height ?? 0;
    if (aH !== bH) return bH - aH;
    return (estimateSize(b, duration) ?? 0) - (estimateSize(a, duration) ?? 0);
  });

  return { size: estimateSize(sorted[0], duration) };
}

function pickBestAudio(
  formats: RawFormat[],
  duration: number | null,
): { size: number | null } {
  const audioOnly = formats.filter(
    (f) =>
      typeof f.acodec === "string" &&
      f.acodec !== "none" &&
      f.vcodec === "none",
  );
  if (audioOnly.length === 0) return { size: null };

  const sorted = [...audioOnly].sort((a, b) => {
    return (estimateSize(b, duration) ?? 0) - (estimateSize(a, duration) ?? 0);
  });

  return { size: estimateSize(sorted[0], duration) };
}

const VIDEO_HEIGHT_CAP: Record<VideoQuality, number | null> = {
  best: null,
  "1080p": 1080,
  "720p": 720,
};

export function summarizeFormats(info: unknown): ProbeResult {
  const raw = (info ?? {}) as RawInfo;
  const formats = Array.isArray(raw.formats)
    ? raw.formats.filter((f) => f && !isStoryboard(f))
    : [];
  const duration = typeof raw.duration === "number" ? raw.duration : null;

  const videoFormats = formats.filter(
    (f) => typeof f.vcodec === "string" && f.vcodec !== "none",
  );
  const audioFormats = formats.filter(
    (f) => typeof f.acodec === "string" && f.acodec !== "none",
  );

  const heights = videoFormats.map((f) =>
    typeof f.height === "number" && f.height > 0 ? f.height : 0,
  );
  const maxHeight = heights.length > 0 ? Math.max(...heights) : null;
  const hasVideo = videoFormats.length > 0;
  const hasAudio = audioFormats.length > 0;

  const videoOptions: VideoQuality[] = [];
  if (hasVideo) videoOptions.push("best");
  if (maxHeight !== null && maxHeight >= 1080) videoOptions.push("1080p");
  if (maxHeight !== null && maxHeight >= 720) videoOptions.push("720p");

  // Оценка размеров для каждого видео-качества
  const bestAudio = pickBestAudio(formats, duration);
  const videoSizes: Partial<Record<VideoQuality, number>> = {};
  for (const q of videoOptions) {
    const cap = VIDEO_HEIGHT_CAP[q];
    const bestVideo = pickBestVideo(formats, cap, duration);
    if (bestVideo.size !== null) {
      const audioSize = bestAudio.size ?? 0;
      videoSizes[q] = bestVideo.size + (hasAudio ? audioSize : 0);
    }
  }

  // Оценка размеров для аудио (один источник, оба качества)
  const audioSizes: Partial<Record<AudioQuality, number>> = {};
  if (hasAudio && bestAudio.size !== null) {
    audioSizes["high"] = bestAudio.size;
    audioSizes["low"] = bestAudio.size;
  }

  return {
    title: typeof raw.title === "string" ? raw.title : "",
    duration,
    maxHeight,
    hasVideo,
    hasAudio,
    videoOptions,
    audioOptions: hasAudio ? [...AUDIO_QUALITIES] : [],
    videoSizes,
    audioSizes,
  };
}

export function videoFormatSelector(quality: VideoQuality): string {
  const cap = VIDEO_HEIGHT_CAP[quality];
  const h = cap === null ? "" : `[height<=${cap}]`;
  return [
    `bestvideo${h}[ext=mp4]+bestaudio[ext=m4a]`,
    `bestvideo${h}+bestaudio[ext=m4a]`,
    `bestvideo${h}[ext=mp4]+bestaudio`,
    `bestvideo${h}+bestaudio`,
    `best${h}`,
    "best",
  ].join("/");
}

export type DownloadRequest = {
  url: string;
  outputTemplate: string;
  audioOnly: boolean;
  videoQuality: VideoQuality;
  audioQuality: AudioQuality;
};

export function buildYtdlpArgs(
  req: DownloadRequest,
  ffmpegLocation?: string | null,
  jsRuntime?: { name: string; bin: string } | null,
): string[] {
  const ffmpegArgs = ffmpegLocation
    ? ["--ffmpeg-location", ffmpegLocation]
    : [];
  const jsArgs = jsRuntime
    ? ["--js-runtimes", `${jsRuntime.name}:${jsRuntime.bin}`]
    : [];
  const mediaArgs = req.audioOnly
    ? [
        req.url,
        "--format",
        "bestaudio/best",
        "--extract-audio",
        "--audio-format",
        "mp3",
        "--audio-quality",
        req.audioQuality === "high" ? "0" : "9",
      ]
    : [req.url, "--format", videoFormatSelector(req.videoQuality)];
  return [
    ...ffmpegArgs,
    ...jsArgs,
    ...mediaArgs,
    "--output",
    req.outputTemplate,
    "--no-playlist",
    "--newline",
  ];
}
