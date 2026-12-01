/**
 * Планировщик очереди задач: максимум одна активная загрузка
 * (MAX_CONCURRENT = 1). Детали запуска неизвестны — получает функцию
 * run из jobRunner.
 */
import type { JobStore } from "./jobStore";

export type JobQueue = {
  /** Запускает следующую pending-задачу, если очередь свободна. */
  schedule: () => void;
};

export function createJobQueue(
  store: JobStore,
  run: (jobId: string) => Promise<void>,
): JobQueue {
  let busy = false;

  const processNext = (): void => {
    if (busy) return;
    const pending = store.nextPending();
    if (!pending) return;
    busy = true;
    run(pending.id).finally(() => {
      busy = false;
      processNext();
    });
  };

  return { schedule: processNext };
}
