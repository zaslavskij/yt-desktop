import type { Job } from "@shared/types";

/**
 * Типизированный клиент IPC для renderer.
 * Использует window.api (exposed через contextBridge в preload).
 */

declare global {
  interface Window {
    api: typeof import("../../preload/index").AppAPI;
  }
}

export const ipc = window.api;

/* ---------- Хелперы ---------- */

export function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

export function formatDate(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

/* ---------- Словарь ошибок (русский) ---------- */

export const ERROR_LABELS: Record<string, string> = {
  cancelled: "Отменено",
  title_failed: "Не удалось получить название",
  download_failed: "Ошибка загрузки",
  file_missing: "Файл не найден",
  unknown: "Неизвестная ошибка",
};
