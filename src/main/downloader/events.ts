/**
 * Шина событий задач (main-процесс).
 * Доменный слой публикует события здесь; delivery (ipc.ts) подписывается
 * и транслирует их в окна. Воркер не знает об Electron.
 */
import { EventEmitter } from "node:events";
import type { Job } from "../../shared/types";

type JobEventMap = {
  /** Задача создана/обновлена (включая прогресс) — полный снимок. */
  updated: [Job];
  /** Задача удалена — payload: id. */
  deleted: [string];
};

class JobEventBus extends EventEmitter<JobEventMap> {}

export const jobEvents = new JobEventBus();
