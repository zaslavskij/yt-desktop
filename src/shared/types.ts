import { z } from "zod";

/* ------------------------------------------------------------------ */
/*  Коды ошибок (порт из yt-downloader/src/lib/errors.ts)              */
/* ------------------------------------------------------------------ */

export const ERROR_CODES = [
  "cancelled",
  "title_failed",
  "download_failed",
  "file_missing",
  "auth_required",
  "rate_limited",
  "cookies_failed",
  "challenge_failed",
  "unknown",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(
  value: string | null | undefined,
): value is ErrorCode {
  return (
    value !== null &&
    value !== undefined &&
    (ERROR_CODES as readonly string[]).includes(value)
  );
}

/* ------------------------------------------------------------------ */
/*  Качество                                                          */
/* ------------------------------------------------------------------ */

/**
 * Уровни качества видео: максимальное / среднее / минимальное.
 * Каждый уровень резолвится в конкретную высоту из лестницы ролика
 * (максимум / медиана / минимум уникальных высот).
 */
export const VIDEO_QUALITIES = ["max", "medium", "min"] as const;
export type VideoQuality = (typeof VIDEO_QUALITIES)[number];

export const AUDIO_QUALITIES = ["high", "low"] as const;
export type AudioQuality = (typeof AUDIO_QUALITIES)[number];

/**
 * Тема интерфейса: светлая / тёмная / системная.
 * «system» следует за настройкой macOS; light/dark принудительно.
 */
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

/**
 * Языки интерфейса. По умолчанию выбирается по системной локали:
 * ru → русский, всё остальное → английский (см. detectLanguage).
 */
export const LANGUAGES = ["ru", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * Браузеры для чтения cookies (--cookies-from-browser).
 * Только те, что есть на macOS и поддерживает yt-dlp.
 */
export const COOKIES_BROWSERS = [
  "chrome",
  "safari",
  "firefox",
  "edge",
  "brave",
  "opera",
  "vivaldi",
  "chromium",
] as const;
export type CookiesBrowser = (typeof COOKIES_BROWSERS)[number];

/**
 * Результат preflight-проверки доступа к cookies-данным браузера:
 * ok — данные читаются; no_access — macOS блокирует (нужен Full Disk Access);
 * not_found — браузер не установлен (или нет профиля).
 */
export type CookiesAccessStatus = "ok" | "no_access" | "not_found";

/** Все принимаемые значения качества видео, включая легаси из старых версий. */
const VIDEO_QUALITY_ALIASES: Record<string, VideoQuality> = {
  max: "max",
  medium: "medium",
  min: "min",
  // легаси: старые тир-ы best/1080p/720p
  best: "max",
  "1080p": "medium",
  "720p": "min",
};

/** Принимает и новые, и легаси-значения качества видео, нормализует к новым. */
export const videoQualitySchema = z
  .union([z.enum(VIDEO_QUALITIES), z.enum(["best", "1080p", "720p"])])
  .transform((v) => VIDEO_QUALITY_ALIASES[v]);

/* ------------------------------------------------------------------ */
/*  Задача                                                            */
/* ------------------------------------------------------------------ */

export const JOB_STATUSES = [
  "pending",
  "processing",
  "done",
  "error",
  "cancelled",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export type Job = {
  id: string;
  url: string;
  status: JobStatus;
  title: string | null;
  progress: number;
  speed: string | null;
  audioOnly: boolean;
  videoQuality: VideoQuality;
  /** Резолвленная высота уровня (пиксели); null — если неизвестна. */
  videoHeight: number | null;
  audioQuality: AudioQuality;
  error: ErrorCode | null;
  errorDetail: string | null;
  filePath: string | null;
  fileName: string | null;
  fileSize: number | null;
  createdAt: number; // unix timestamp (секунды)
};

/* ------------------------------------------------------------------ */
/*  Probe (метаданные видео)                                          */
/* ------------------------------------------------------------------ */

/**
 * Опция качества видео: уровень, резолвленный в разрешение ролика.
 * sizeBytes — оценка размера итогового файла (видео + аудио), null если неизвестна.
 */
export type VideoOption = {
  tier: VideoQuality;
  width: number | null;
  /** Высота потока уровня (пиксели); null — если у формата не указана. */
  height: number | null;
  sizeBytes: number | null;
};

export type ProbeResult = {
  title: string;
  duration: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
  /** Доступные уровни качества видео с разрешением и оценкой размера. */
  videoOptions: VideoOption[];
  audioOptions: AudioQuality[];
  /** Оценка размера файла (байты) для каждого аудио-качества. */
  audioSizes: Partial<Record<AudioQuality, number>>;
  /** Лучшее превью из массива thumbnails yt-dlp; null — если нет. */
  previewUrl: string | null;
  /** Одиночный thumbnail из yt-dlp — фолбэк, если превью нет. */
  thumbnailUrl: string | null;
};

/* ------------------------------------------------------------------ */
/*  Настройки                                                         */
/* ------------------------------------------------------------------ */

export type AppSettings = {
  downloadsDir: string;
  videoQuality: VideoQuality;
  audioQuality: AudioQuality;
  audioOnly: boolean;
  theme: Theme;
  /** Язык интерфейса (сохраняется в settings.json; дефолт — по системной локали). */
  language: Language;
  /**
   * Браузер для чтения cookies (--cookies-from-browser); null — не использовать.
   * Cookies нужны YouTube, чтобы не ловить «Sign in to confirm you're not a bot» и 429.
   */
  cookiesFromBrowser: CookiesBrowser | null;
  /**
   * Файл cookies.txt в формате Netscape (--cookies); null — не использовать.
   * Взаимоисключается с cookiesFromBrowser (файл имеет приоритет): лечит браузеры,
   * которые yt-dlp не умеет читать (например, Яндекс.Браузер), и TCC-блокировки.
   */
  cookiesFile: string | null;
};

/* ------------------------------------------------------------------ */
/*  Zod-схемы для IPC-валидации                                       */
/* ------------------------------------------------------------------ */

// Сообщения zod-схем — стабильные ключи («invalid_url», «empty_path»):
// переводятся в ipc.ts (safeHandle) по текущему языку через каталог i18n.
export const createJobSchema = z.object({
  url: z.string().url("invalid_url"),
  audioOnly: z.boolean().default(false),
  videoQuality: videoQualitySchema.default("max"),
  videoHeight: z.number().int().positive().nullable().default(null),
  audioQuality: z.enum(AUDIO_QUALITIES).default("high"),
});

export type CreateJobInput = z.infer<typeof createJobSchema>;

export const probeSchema = z.object({
  url: z.string().url("invalid_url"),
});

/** Preflight-проверка доступа к cookies-данным браузера (cookies:check). */
export const cookiesCheckSchema = z.object({
  browser: z.enum(COOKIES_BROWSERS),
});

/** Частичный патч настроек (settings:set и загрузка из settings.json). */
export const settingsPatchSchema = z.object({
  downloadsDir: z.string().min(1, "empty_path").optional(),
  videoQuality: videoQualitySchema.optional(),
  audioQuality: z.enum(AUDIO_QUALITIES).optional(),
  audioOnly: z.boolean().optional(),
  theme: z.enum(THEMES).optional(),
  language: z.enum(LANGUAGES).optional(),
  cookiesFromBrowser: z.enum(COOKIES_BROWSERS).nullable().optional(),
  cookiesFile: z.string().min(1, "empty_path").nullable().optional(),
});

export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

/* ------------------------------------------------------------------ */
/*  Персист истории задач (jobs.json)                                  */
/* ------------------------------------------------------------------ */

/** Версия формата файла истории задач. */
export const JOBS_FILE_VERSION = 1;

/**
 * Схема задачи при загрузке из истории. Легаси-значения качества видео
 * нормализуются videoQualitySchema (best→max, 1080p→medium, 720p→min).
 */
export const jobSchema = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  status: z.enum(JOB_STATUSES),
  title: z.string().nullable(),
  progress: z.number(),
  speed: z.string().nullable(),
  audioOnly: z.boolean(),
  videoQuality: videoQualitySchema,
  videoHeight: z.number().int().positive().nullable(),
  audioQuality: z.enum(AUDIO_QUALITIES),
  error: z.enum(ERROR_CODES).nullable(),
  errorDetail: z.string().nullable(),
  filePath: z.string().nullable(),
  fileName: z.string().nullable(),
  fileSize: z.number().nullable(),
  createdAt: z.number(),
});

/** Файл истории задач: версионированный конверт. */
export const jobsFileSchema = z.object({
  version: z.literal(JOBS_FILE_VERSION),
  jobs: z.array(jobSchema),
});

/* ------------------------------------------------------------------ */
/*  IPC-контракт: каналы                                              */
/* ------------------------------------------------------------------ */

/**
 * Типизированный IPC-контракт между main и renderer.
 * Каждый канал описывает входные и выходные типы.
 */
export type IpcChannels = {
  /* jobs */
  "jobs:create": { input: CreateJobInput; output: Job };
  "jobs:list": { input: void; output: Job[] };
  "jobs:cancel": { input: { id: string }; output: void };
  "jobs:delete": { input: { id: string }; output: void };
  "jobs:probe": { input: { url: string }; output: ProbeResult };

  /* files */
  "files:pickDir": { input: void; output: string | null };
  "files:pickFile": { input: void; output: string | null };
  "files:reveal": { input: { filePath: string }; output: void };

  /* cookies */
  "cookies:check": {
    input: { browser: CookiesBrowser };
    output: CookiesAccessStatus;
  };

  /* settings */
  "settings:get": { input: void; output: AppSettings };
  "settings:set": { input: Partial<AppSettings>; output: AppSettings };

  /* app */
  "app:version": { input: void; output: string };
  "app:openPrivacySettings": { input: void; output: void };
  "app:openHelp": { input: void; output: void };
};

/** Типы событий main → renderer (ipcRenderer.on). */
export type IpcEvents = {
  /** Обновление задачи (включая прогресс и скорость). */
  "jobs:updated": Job;
  /** Задача удалена — payload: id. */
  "jobs:deleted": string;
};

/* ------------------------------------------------------------------ */
/*  Ошибки IPC                                                        */
/* ------------------------------------------------------------------ */

/**
 * Ошибка с кодом для IPC. Кастомные поля Error не переживают сериализацию
 * через ipcMain.handle, поэтому код сериализуется в префикс сообщения
 * («code: message») и разбирается parseIpcErrorMessage на стороне renderer.
 */
export class IpcError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "IpcError";
  }
}

/** Извлекает код и текст из сообщения формата «code: message». */
export function parseIpcErrorMessage(raw: string): {
  code: string | null;
  message: string;
} {
  const m = /^([a-z_]+): ([\s\S]*)$/.exec(raw);
  return m ? { code: m[1], message: m[2] } : { code: null, message: raw };
}
