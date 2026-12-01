/**
 * Файловое хранилище истории задач (персист в userData/jobs.json).
 * Не зависит от Electron — путь к файлу инжектируется снаружи.
 * Запись атомарная (tmp + rename): краш посреди записи не портит файл.
 */
import fs from "fs";
import path from "path";
import { z } from "zod";
import {
  jobsFileSchema,
  jobSchema,
  JOBS_FILE_VERSION,
} from "../../shared/types";
import type { Job } from "../../shared/types";

export type JobStorage = {
  /** Загружает историю; отсутствующий/битый файл → []. */
  load(): Job[];
  /** Атомарно сохраняет полный снимок задач. */
  save(jobs: Job[]): void;
};

/** Конверт без валидации версии — для «спасения» частично битого файла. */
const envelopeSchema = z.object({ jobs: z.array(z.unknown()) });

export function createFileJobStorage(filePath: string): JobStorage {
  return {
    load(): Job[] {
      let json: unknown;
      try {
        json = JSON.parse(fs.readFileSync(filePath, "utf8"));
      } catch {
        return []; // файла нет или он битый — начинаем с пустой истории
      }

      const full = jobsFileSchema.safeParse(json);
      if (full.success) return full.data.jobs;

      // Частично битый файл: вытаскиваем валидные записи по одной,
      // чтобы одна испорченная запись не топила всю историю.
      const envelope = envelopeSchema.safeParse(json);
      if (!envelope.success) return [];
      const jobs: Job[] = [];
      for (const item of envelope.data.jobs) {
        const parsed = jobSchema.safeParse(item);
        if (parsed.success) {
          const job: Job = parsed.data; // тип-проверка: схема парсится в Job
          jobs.push(job);
        }
      }
      return jobs;
    },

    save(jobs: Job[]): void {
      const data = JSON.stringify(
        { version: JOBS_FILE_VERSION, jobs },
        null,
        2,
      );
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.tmp`;
      try {
        fs.writeFileSync(tmp, data, "utf8");
        fs.renameSync(tmp, filePath);
      } catch (e) {
        // не оставляем мусор от прерванной записи
        try {
          fs.unlinkSync(tmp);
        } catch {
          /* tmp уже удалён */
        }
        throw e;
      }
    },
  };
}
