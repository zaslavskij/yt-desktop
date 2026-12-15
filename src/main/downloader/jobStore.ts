/**
 * Репозиторий задач в памяти (доменный слой) с персистом истории.
 * CRUD + публикация изменений в jobEvents; не знает об Electron.
 * Хранилище (порт JobStorage) подключается снаружи: статусы пишутся
 * немедленно, прогресс — с дебаунсом (шлётся на каждую строку вывода).
 */
import fs from "fs";
import { jobEvents } from "./events";
import { messages } from "../../shared/i18n";
import type { JobStorage } from "./jobStorage";
import type {
  CreateJobInput,
  Job,
  Language,
  PlaylistGroupSummary,
  PlaylistRef,
} from "../../shared/types";

/** Дебаунс записи прогресс-обновлений (мс). */
const SAVE_DEBOUNCE_MS = 500;

/** Активные статусы задач (очередь/загрузка). */
const isActive = (job: Job): boolean =>
  job.status === "pending" || job.status === "processing";

/**
 * Сводка по группе плейлиста: сколько завершено / с ошибками / отменено.
 * total — по фактическим задачам в истории (могли быть удалены).
 */
export function summarizeGroup(
  jobs: Job[],
  playlist: PlaylistRef,
): PlaylistGroupSummary {
  const members = jobs.filter((j) => j.playlist?.id === playlist.id);
  const count = (status: Job["status"]): number =>
    members.filter((j) => j.status === status).length;
  return {
    playlistId: playlist.id,
    title: playlist.title,
    total: members.length || playlist.total,
    done: count("done"),
    error: count("error"),
    cancelled: count("cancelled"),
  };
}

/**
 * Нормализует задачу из истории при восстановлении после перезапуска:
 * - processing → pending: приложение убито на середине — очередь продолжит
 *   загрузку (yt-dlp дорезает .part-файлы сам, output-шаблон стабилен);
 * - done с пропавшим файлом → error/file_missing (файл удалён или перемещён).
 * Язык errorDetail — параметр (дефолт «ru» — для тестов и обратной совместимости).
 */
export function prepareRestoredJob(job: Job, lang: Language = "ru"): Job {
  if (job.status === "processing") {
    return { ...job, status: "pending", progress: 0, speed: null };
  }
  if (
    job.status === "done" &&
    job.filePath !== null &&
    !fs.existsSync(job.filePath)
  ) {
    return {
      ...job,
      status: "error",
      error: "file_missing",
      errorDetail: messages(lang).domain.fileMissingDetail,
    };
  }
  return job;
}

export class JobStore {
  private readonly jobs = new Map<string, Job>();
  private storage: JobStorage | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(storage?: JobStorage) {
    this.storage = storage ?? null;
  }

  /** Подключает/отключает хранилище истории (персист в jobs.json). */
  setStorage(storage: JobStorage | null): void {
    this.storage = storage;
  }

  /**
   * Гидратирует репозиторий из истории (при старте приложения).
   * Задачи нормализуются prepareRestoredJob; события не публикуются —
   * renderer получает список через jobs:list. Заменяет всё содержимое.
   */
  restore(jobs: Job[], lang: Language = "ru"): void {
    this.jobs.clear();
    for (const job of jobs) {
      const prepared = prepareRestoredJob(job, lang);
      this.jobs.set(prepared.id, prepared);
    }
  }

  /** Создаёт задачу и публикует событие updated. */
  create(input: CreateJobInput): Job {
    const job: Job = {
      id: crypto.randomUUID(),
      url: input.url,
      status: "pending",
      title: input.title ?? null,
      playlist: input.playlist ?? null,
      progress: 0,
      speed: null,
      audioOnly: input.audioOnly,
      videoQuality: input.videoQuality,
      videoHeight: input.videoHeight,
      audioQuality: input.audioQuality,
      error: null,
      errorDetail: null,
      filePath: null,
      fileName: null,
      fileSize: null,
      createdAt: Math.floor(Date.now() / 1000),
    };
    this.jobs.set(job.id, job);
    jobEvents.emit("updated", { ...job });
    this.saveNow();
    return { ...job };
  }

  get(id: string): Job | undefined {
    return this.jobs.get(id);
  }

  list(): Job[] {
    return [...this.jobs.values()].map((j) => ({ ...j }));
  }

  /** Применяет патч и публикует событие updated. */
  update(id: string, patch: Partial<Job>): void {
    const job = this.jobs.get(id);
    if (!job) return;
    Object.assign(job, patch);
    jobEvents.emit("updated", { ...job });
    // Прогресс приходит на каждую строку вывода yt-dlp — пишем с дебаунсом;
    // всё остальное (статус, имя файла, …) — немедленно.
    const progressOnly = Object.keys(patch).every(
      (k) => k === "progress" || k === "speed",
    );
    if (progressOnly) this.scheduleSave();
    else this.saveNow();
    // Плейлист завершён (активных задач в группе не осталось) — сводка
    // для одного группового оповещения вместо спама поштучными.
    if (job.playlist && !progressOnly) this.emitGroupFinished(job.playlist);
  }

  /** Публикует сводку группы, если в ней не осталось активных задач. */
  private emitGroupFinished(playlist: PlaylistRef): void {
    const jobs = this.list();
    if (jobs.some((j) => j.playlist?.id === playlist.id && isActive(j))) return;
    jobEvents.emit("groupFinished", summarizeGroup(jobs, playlist));
  }

  /** Удаляет задачу и публикует событие deleted. */
  remove(id: string): void {
    if (!this.jobs.delete(id)) return;
    jobEvents.emit("deleted", id);
    this.saveNow();
  }

  /** Первая задача в очереди (status === "pending"). */
  nextPending(): Job | undefined {
    return [...this.jobs.values()].find((j) => j.status === "pending");
  }

  /** Дописывает отложенный прогресс-снимок (вызывается при выходе). */
  flush(): void {
    if (this.saveTimer === null) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.saveNow();
  }

  /** Сохраняет полный снимок немедленно (с отменой отложенной записи). */
  private saveNow(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.storage) return;
    try {
      this.storage.save(this.list());
    } catch (e) {
      // не удалось сохранить — не блокируем работу (паттерн settings.ts)
      console.error(
        `[jobs] не удалось сохранить историю: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  /** Откладывает запись прогресс-обновлений. */
  private scheduleSave(): void {
    if (!this.storage || this.saveTimer !== null) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, SAVE_DEBOUNCE_MS);
  }
}
