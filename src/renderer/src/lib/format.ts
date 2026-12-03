/** Форматирование размеров, дат и длительности для отображения. */
import type { Messages } from "@shared/i18n";

export function formatBytes(bytes: number | null, m: Messages): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${m.format.kb}`;
  return `${(bytes / 1024 / 1024).toFixed(1)} ${m.format.mb}`;
}

export function formatDate(unixSec: number, m: Messages): string {
  return new Date(unixSec * 1000).toLocaleString(m.format.locale, {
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
