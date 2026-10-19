/** Парсер прогресса из вывода yt-dlp (порт из yt-downloader). */

export type ProgressInfo = { progress: number; speed: string | null };

const PROGRESS_RE = /\[download\]\s+([\d.]+)%/;
const SPEED_RE = /at\s+([\d.]+\S+\/s)/;

export function parseProgressLine(line: string): ProgressInfo | null {
  const match = PROGRESS_RE.exec(line);
  if (!match) return null;
  const progress = Math.round(parseFloat(match[1]));
  const speed = SPEED_RE.exec(line)?.[1] ?? null;
  return { progress, speed };
}
