/**
 * Чистая логика выбора форматов yt-dlp (порт из yt-downloader).
 * Типы (VideoQuality, ProbeResult и т.д.) — единственный источник:
 * src/shared/types.ts.
 */
import { AUDIO_QUALITIES } from "../../shared/types";
import type {
  AudioQuality,
  PlaylistEntry,
  PlaylistProbeResult,
  ProbeResult,
  VideoOption,
  VideoQuality,
} from "../../shared/types";

type RawFormat = {
  format_id?: string;
  vcodec?: string | null;
  acodec?: string | null;
  width?: number | null;
  height?: number | null;
  protocol?: string | null;
  format_note?: string | null;
  ext?: string | null;
  filesize?: number | null;
  filesize_approx?: number | null;
  tbr?: number | null;
};

type RawThumbnail = {
  url?: string | null;
  width?: number | null;
  height?: number | null;
  preference?: number | null;
};

type RawInfo = {
  title?: string | null;
  duration?: number | null;
  thumbnail?: string | null;
  thumbnails?: RawThumbnail[] | null;
  formats?: RawFormat[] | null;
};

/** Flat-элемент плейлиста (yt-dlp --flat-playlist: без резолва форматов). */
type RawFlatEntry = {
  id?: string | null;
  url?: string | null;
  webpage_url?: string | null;
  ie_key?: string | null;
  title?: string | null;
  duration?: number | null;
  thumbnail?: string | null;
  thumbnails?: RawThumbnail[] | null;
};

/** JSON пробы плейлиста (yt-dlp -J --flat-playlist). */
type RawPlaylistInfo = {
  _type?: string | null;
  title?: string | null;
  thumbnail?: string | null;
  thumbnails?: RawThumbnail[] | null;
  entries?: (RawFlatEntry | null)[] | null;
};

/** Аргументы --js-runtimes для yt-dlp (единое место конструирования). */
export function jsRuntimeArgs(
  rt: { name: string; bin: string } | null | undefined,
): string[] {
  return rt ? ["--js-runtimes", `${rt.name}:${rt.bin}`] : [];
}

/**
 * Аргументы --remote-components для yt-dlp (единое место конструирования).
 * Разрешаем автообновление EJS solver-скриптов (n-челлендж YouTube) с GitHub:
 * вшитые в бинарь скрипты устаревают вместе с ним, а YouTube меняет челленджи
 * чаще — свежие скрипты подтягиваются автоматически (см. wiki EJS).
 */
export function remoteComponentsArgs(): string[] {
  return ["--remote-components", "ejs:github"];
}

/**
 * Аргументы cookies для yt-dlp (единое место конструирования).
 * Cookies нужны YouTube, чтобы не ловить «Sign in to confirm you're not a bot»
 * и HTTP 429. Источники: файл cookies.txt (--cookies, формат Netscape) имеет
 * приоритет над браузером (--cookies-from-browser); null/undefined — не
 * использовать (источник не выбран в настройках).
 */
export function cookiesArgs(
  browser: string | null | undefined,
  cookiesFile?: string | null,
): string[] {
  if (cookiesFile) return ["--cookies", cookiesFile];
  return browser ? ["--cookies-from-browser", browser] : [];
}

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
 * Выбирает лучшее превью из массива thumbnails yt-dlp: максимум по площади
 * width × height (без размеров — площадь 0), тай-брейк по preference.
 * Записи без валидного url игнорируются. Возвращает URL или null.
 */
export function pickPreviewThumbnail(
  thumbnails: RawThumbnail[] | null | undefined,
): string | null {
  const candidates = (Array.isArray(thumbnails) ? thumbnails : []).filter(
    (t): t is RawThumbnail & { url: string } =>
      typeof t?.url === "string" && t.url.length > 0,
  );
  if (candidates.length === 0) return null;
  const area = (t: RawThumbnail): number =>
    (typeof t.width === "number" && t.width > 0 ? t.width : 0) *
    (typeof t.height === "number" && t.height > 0 ? t.height : 0);
  const pref = (t: RawThumbnail): number =>
    typeof t.preference === "number" ? t.preference : 0;
  const best = candidates.reduce((a, b) =>
    area(b) > area(a) || (area(b) === area(a) && pref(b) > pref(a)) ? b : a,
  );
  return best.url;
}

/** Результат выбора формата: размер и разрешение. */
type PickedFormat = {
  size: number | null;
  width: number | null;
  height: number | null;
};

/**
 * Выбирает лучший видео-only формат в пределах cap (null — без ограничения):
 * prefer mp4, then max height, then max size. Возвращает размер и разрешение.
 */
function pickBestVideo(
  formats: RawFormat[],
  cap: number | null,
  duration: number | null,
): PickedFormat {
  const empty: PickedFormat = { size: null, width: null, height: null };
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
  if (capped.length === 0) return empty;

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

  const f = sorted[0];
  return {
    size: estimateSize(f, duration),
    width: typeof f.width === "number" && f.width > 0 ? f.width : null,
    height: typeof f.height === "number" && f.height > 0 ? f.height : null,
  };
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

/**
 * Резолвит лестницу уникальных высот ролика в три уровня:
 * «max» — максимальная высота, «medium» — медиана (`floor(n/2)`), «min» — минимальная.
 * Совпадающие уровни дедуплицируются (лестница из 1–2 высот даёт 1–2 опции).
 */
function resolveTiers(
  heights: number[],
): { tier: VideoQuality; height: number | null }[] {
  const ladder = [...new Set(heights)].sort((a, b) => a - b);
  if (ladder.length === 0) return [];
  const picks: [VideoQuality, number | null][] = [
    ["max", ladder[ladder.length - 1]],
    ["medium", ladder[Math.floor(ladder.length / 2)]],
    ["min", ladder[0]],
  ];
  const out: { tier: VideoQuality; height: number | null }[] = [];
  const seen = new Set<number>();
  for (const [tier, height] of picks) {
    if (height !== null && seen.has(height)) continue;
    if (height !== null) seen.add(height);
    out.push({ tier, height });
  }
  return out;
}
/**
 * Номинальные битрейты LAME VBR для --audio-quality 0 (V0) и 9 (V9), kbps.
 * Итоговый аудиофайл — MP3, перекодированный из bestaudio, поэтому его размер
 * определяется качеством кодирования и длительностью, а не исходным потоком.
 */
const MP3_VBR_KBPS: Record<AudioQuality, number> = { high: 245, low: 65 };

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

  const heights = videoFormats
    .map((f) =>
      typeof f.height === "number" && f.height > 0 ? f.height : null,
    )
    .filter((h): h is number => h !== null);
  const hasVideo = videoFormats.length > 0;
  const hasAudio = audioFormats.length > 0;

  // Три уровня из лестницы высот: max / medium (медиана) / min
  const tiers = resolveTiers(heights);
  // Видео есть, но высоты неизвестны — единственный уровень без ограничения
  if (tiers.length === 0 && hasVideo) tiers.push({ tier: "max", height: null });

  // Оценка размеров: видео-поток уровня + аудиодорожка (видео всегда со звуком).
  // Разрешение показываем у реально выбираемого формата — как в селекторе загрузки.
  const bestAudio = pickBestAudio(formats, duration);
  const videoOptions: VideoOption[] = tiers.map(({ tier, height }) => {
    const bestVideo = pickBestVideo(formats, height, duration);
    const sizeBytes =
      bestVideo.size !== null
        ? bestVideo.size + (hasAudio ? (bestAudio.size ?? 0) : 0)
        : null;
    return {
      tier,
      width: bestVideo.width,
      height: bestVideo.height ?? height,
      sizeBytes,
    };
  });

  // Оценка размеров для аудио: итоговый файл перекодируется в MP3 с
  // --audio-quality 0|9, поэтому размер = битрейт VBR × длительность.
  // Без длительности оценку не показываем — лучше ничего, чем неверные цифры.
  const audioSizes: Partial<Record<AudioQuality, number>> = {};
  if (hasAudio && typeof duration === "number" && duration > 0) {
    for (const q of AUDIO_QUALITIES) {
      audioSizes[q] = Math.round(MP3_VBR_KBPS[q] * 125 * duration); // kbps × 125 = bytes/s
    }
  }

  return {
    title: typeof raw.title === "string" ? raw.title : "",
    duration,
    hasVideo,
    hasAudio,
    videoOptions,
    audioOptions: hasAudio ? [...AUDIO_QUALITIES] : [],
    audioSizes,
    previewUrl: pickPreviewThumbnail(raw.thumbnails),
    thumbnailUrl:
      typeof raw.thumbnail === "string" && raw.thumbnail.length > 0
        ? raw.thumbnail
        : null,
  };
}

/* ------------------------------------------------------------------ */
/*  Плейлисты: распознавание и разбор flat-пробы                       */
/* ------------------------------------------------------------------ */

/** URL «похож на плейлист»: list=, /playlist, каналы (uploads как плейлист). */
const PLAYLIST_URL_RE =
  /[?&]list=|\/playlist(\/|$|\?)|\/channel\/|\/@|\/user\//;

export function looksLikePlaylistUrl(url: string): boolean {
  return PLAYLIST_URL_RE.test(url);
}

/**
 * Извлекает id одиночного видео из ссылки (watch?v=…, youtu.be/…, shorts/…).
 * null — ссылка не ведёт на конкретное видео (например, /playlist?list=…).
 */
export function extractSingleVideoId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  if (host === "youtu.be") {
    const id = u.pathname.split("/").filter(Boolean)[0];
    return id || null;
  }
  if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return null;
  const v = u.searchParams.get("v");
  if (v) return v;
  const m = /^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]+)/.exec(u.pathname);
  return m ? m[1] : null;
}

/** URL элемента плейлиста: webpage_url → url → сборка YouTube по id. */
function flatEntryUrl(e: RawFlatEntry): string | null {
  if (typeof e.webpage_url === "string" && /^https?:\/\//.test(e.webpage_url))
    return e.webpage_url;
  if (typeof e.url === "string" && /^https?:\/\//.test(e.url)) return e.url;
  const id = typeof e.id === "string" ? e.id : "";
  const ie = typeof e.ie_key === "string" ? e.ie_key.toLowerCase() : "";
  if (id && (ie.includes("youtube") || /^[A-Za-z0-9_-]{11}$/.test(id))) {
    return `https://www.youtube.com/watch?v=${id}`;
  }
  return null;
}

/**
 * Разбирает JSON flat-пробы плейлиста (yt-dlp -J --flat-playlist).
 * Возвращает null, если это не плейлист (нет entries) — вызывающий
 * падает на обычную пробу одиночного видео.
 */
export function summarizePlaylist(
  info: unknown,
  sourceUrl: string,
): PlaylistProbeResult | null {
  const raw = (info ?? {}) as RawPlaylistInfo;
  if (!Array.isArray(raw.entries)) return null;

  const entries: PlaylistEntry[] = [];
  const seen = new Set<string>();
  for (const e of raw.entries) {
    if (!e) continue;
    const url = flatEntryUrl(e);
    if (!url) continue;
    const id = typeof e.id === "string" && e.id ? e.id : url;
    if (seen.has(id)) continue; // в плейлистах YouTube бывают повторы
    seen.add(id);
    entries.push({
      id,
      url,
      title: typeof e.title === "string" && e.title ? e.title : "—",
      duration:
        typeof e.duration === "number" && e.duration > 0 ? e.duration : null,
      thumbnailUrl:
        pickPreviewThumbnail(e.thumbnails) ??
        (typeof e.thumbnail === "string" && e.thumbnail ? e.thumbnail : null),
    });
  }

  const durations = entries
    .map((e) => e.duration)
    .filter((d): d is number => d !== null);

  return {
    kind: "playlist",
    title: typeof raw.title === "string" && raw.title ? raw.title : "",
    entries,
    totalDuration:
      durations.length > 0 ? durations.reduce((sum, d) => sum + d, 0) : null,
    thumbnailUrl:
      pickPreviewThumbnail(raw.thumbnails) ??
      (typeof raw.thumbnail === "string" && raw.thumbnail
        ? raw.thumbnail
        : (entries[0]?.thumbnailUrl ?? null)),
    hasSingleVideo: extractSingleVideoId(sourceUrl) !== null,
  };
}

/**
 * Селектор --format для видео: берём лучший видео-поток в пределах cap
 * (null — без ограничения, «максимальное») и обязательно мержим аудио.
 * Все ветки содержат звук: либо `+bestaudio`, либо комбинированный формат
 * с явным `[acodec!=none]`; голого `best` (потенциально без звука) нет.
 */
export function videoFormatSelector(cap: number | null): string {
  const h = cap === null ? "" : `[height<=${cap}]`;
  return [
    `bestvideo${h}[ext=mp4]+bestaudio[ext=m4a]`,
    `bestvideo${h}+bestaudio[ext=m4a]`,
    `bestvideo${h}[ext=mp4]+bestaudio`,
    `bestvideo${h}+bestaudio`,
    `best${h}[acodec!=none]`,
    "best[acodec!=none]",
  ].join("/");
}

export type DownloadRequest = {
  url: string;
  outputTemplate: string;
  audioOnly: boolean;
  videoQuality: VideoQuality;
  /** Резолвленная высота уровня (пиксели); null — максимальное качество. */
  videoHeight: number | null;
  audioQuality: AudioQuality;
};

/**
 * Фолбэк-cap высоты, когда резолвленная высота неизвестна (легаси-клиенты,
 * не присылающие videoHeight): «medium» ≈ 1080p, «min» ≈ 720p, «max» — без cap.
 */
const LEGACY_TIER_CAP: Record<VideoQuality, number | null> = {
  max: null,
  medium: 1080,
  min: 720,
};

export function buildYtdlpArgs(
  req: DownloadRequest,
  ffmpegLocation?: string | null,
  jsRuntime?: { name: string; bin: string } | null,
  cookiesBrowser?: string | null,
  cookiesFile?: string | null,
): string[] {
  const ffmpegArgs = ffmpegLocation
    ? ["--ffmpeg-location", ffmpegLocation]
    : [];
  const jsArgs = jsRuntimeArgs(jsRuntime);
  const cookieArgs = cookiesArgs(cookiesBrowser, cookiesFile);
  const cap = req.videoHeight ?? LEGACY_TIER_CAP[req.videoQuality];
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
    : [req.url, "--format", videoFormatSelector(cap)];
  return [
    ...ffmpegArgs,
    ...jsArgs,
    ...remoteComponentsArgs(),
    ...cookieArgs,
    ...mediaArgs,
    "--output",
    req.outputTemplate,
    "--no-playlist",
    "--newline",
  ];
}
