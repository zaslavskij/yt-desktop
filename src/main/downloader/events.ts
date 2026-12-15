/**
 * Шина событий задач (main-процесс).
 * Доменный слой публикует события здесь; delivery (ipc.ts) подписывается
 * и транслирует их в окна. Воркер не знает об Electron.
 */
import { EventEmitter } from "node:events";
import type { Job, PlaylistGroupSummary } from "../../shared/types";

type JobEventMap = {
  /** Задача создана/обновлена (включая прогресс) — полный снимок. */
  updated: [Job];
  /** Задача удалена — payload: id. */
  deleted: [string];
  /**
   * Все задачи плейлиста завершены (done/error/cancelled) — сводка
   * для группового оповещения (поштучные для плейлистов молчат).
   */
  groupFinished: [PlaylistGroupSummary];
};

class JobEventBus extends EventEmitter<JobEventMap> {}

export const jobEvents = new JobEventBus();
