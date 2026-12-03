/**
 * Нативные оповещения macOS (Electron Notification) о завершении загрузки
 * и ошибках. Подписывается на шину jobEvents (см. downloader/events.ts) —
 * доменный слой об Electron не знает, как и ipc.ts.
 *
 * Триггер — переход задачи в терминальный статус (done/error): шина шлёт
 * updated на каждое изменение (включая прогресс), поэтому ведётся карта
 * предыдущих статусов — иначе оповещение дублировалось бы. cancelled не
 * оповещается: отмена — намеренное действие пользователя.
 */
import { Notification, BrowserWindow, shell } from "electron";
import { jobEvents } from "./downloader/events";
import { messages } from "../shared/i18n";
import type { Job, JobStatus, Language } from "../shared/types";

/** Максимальная длина тела оповещения (длинные ошибки обрезаем). */
const MAX_BODY = 200;

/** Действие по клику на оповещение. */
export type NotificationAction =
  { type: "reveal"; filePath: string } | { type: "focus" };

export type NotificationPayload = {
  title: string;
  body: string;
  action: NotificationAction;
};

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * Чистая логика: что показать при изменении статуса задачи.
 * Возвращает null, если оповещение не нужно (незавершённые статусы,
 * отмена, повторные апдейты терминального статуса).
 */
export function notificationFor(
  prev: JobStatus | undefined,
  job: Job,
  lang: Language = "ru",
): NotificationPayload | null {
  const m = messages(lang);
  if (prev === job.status) return null;
  if (job.status === "done") {
    return {
      title: m.notifications.doneTitle,
      body: truncate(job.title ?? job.fileName ?? job.url, MAX_BODY),
      action: job.filePath
        ? { type: "reveal", filePath: job.filePath }
        : { type: "focus" },
    };
  }
  if (job.status === "error") {
    return {
      title: m.notifications.errorTitle,
      body: truncate(job.errorDetail ?? job.url, MAX_BODY),
      action: { type: "focus" },
    };
  }
  return null;
}

/**
 * Живые уведомления: держим ссылки, пока пользователь их не закрыл,
 * иначе V8 может собрать мусор и click-хендлер перестанет срабатывать.
 */
const alive = new Set<Notification>();

function showNotification(payload: NotificationPayload): void {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: payload.title, body: payload.body });
  alive.add(n);
  const drop = () => alive.delete(n);
  n.on("close", drop);
  n.on("click", () => {
    if (payload.action.type === "reveal") {
      shell.showItemInFolder(payload.action.filePath);
    } else {
      const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
      win?.show();
      win?.focus();
    }
    drop();
  });
  n.show();
}

let wired = false;

/**
 * Подписывается на события задач и показывает оповещения (вызывается один раз).
 * Язык оповещений берётся из getLang на момент события (в проде — настройка
 * языка из settings.json, инжекция как у initWorker; дефолт — русский).
 */
export function initNotifications(getLang: () => Language = () => "ru"): void {
  if (wired) return;
  wired = true;
  const lastStatus = new Map<string, JobStatus>();
  jobEvents.on("updated", (job) => {
    const prev = lastStatus.get(job.id);
    lastStatus.set(job.id, job.status);
    const payload = notificationFor(prev, job, getLang());
    if (payload) showNotification(payload);
  });
  jobEvents.on("deleted", (id) => lastStatus.delete(id));
}
