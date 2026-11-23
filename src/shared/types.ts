import { z } from "zod";

/* ------------------------------------------------------------------ */
/*  Коды ошибок (порт из yt-downloader/src/lib/errors.ts)              */
/* ------------------------------------------------------------------ */

export const ERROR_CODES = [
  "cancelled",
  "title_failed",
  "download_failed",
  "file_missing",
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

export type JobStatus =
  "pending" | "processing" | "done" | "error" | "cancelled";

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
/*  Прогресс (событие main → renderer)                                */
/* ------------------------------------------------------------------ */

export type ProgressInfo = {
  jobId: string;
  progress: number;
  speed: string | null;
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
};

/* ------------------------------------------------------------------ */
/*  Настройки                                                         */
/* ------------------------------------------------------------------ */

export type AppSettings = {
  downloadsDir: string;
  videoQuality: VideoQuality;
  audioQuality: AudioQuality;
  audioOnly: boolean;
};

/* ------------------------------------------------------------------ */
/*  Zod-схемы для IPC-валидации                                       */
/* ------------------------------------------------------------------ */

export const createJobSchema = z.object({
  url: z.string().url("Некорректная ссылка"),
  audioOnly: z.boolean().default(false),
  videoQuality: videoQualitySchema.default("max"),
  videoHeight: z.number().int().positive().nullable().default(null),
  audioQuality: z.enum(AUDIO_QUALITIES).default("high"),
});

export type CreateJobInput = z.infer<typeof createJobSchema>;

export const probeSchema = z.object({
  url: z.string().url("Некорректная ссылка"),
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
  "files:reveal": { input: { filePath: string }; output: void };

  /* settings */
  "settings:get": { input: void; output: AppSettings };
  "settings:set": { input: Partial<AppSettings>; output: AppSettings };
};

/** Тип для события прогресса (main → renderer через ipcRenderer.on). */
export type IpcEvents = {
  "jobs:progress": ProgressInfo;
  "jobs:updated": Job;
};
