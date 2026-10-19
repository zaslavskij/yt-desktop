import fs from "fs";
import path from "path";

/**
 * Удаляет все файлы задачи `${jobId}.*` в каталоге загрузок,
 * включая частичные (.part и т.п.), которые оставляет yt-dlp.
 */
export function removeJobFiles(downloadsDir: string, jobId: string): void {
  let files: string[] = [];
  try {
    files = fs.readdirSync(downloadsDir).filter((f) => f.startsWith(jobId));
  } catch {
    return; // каталог мог быть удалён
  }
  for (const file of files) {
    try {
      fs.unlinkSync(path.join(downloadsDir, file));
    } catch {
      /* уже удалён */
    }
  }
}

/**
 * Выбирает итоговый файл загрузки из файлов задачи:
 * mp4 (видео) > mp3 (аудио) > первый попавшийся.
 */
export function pickDownloadedFile(files: string[]): string | undefined {
  return (
    files.find((f) => f.endsWith(".mp4")) ??
    files.find((f) => f.endsWith(".mp3")) ??
    files[0]
  );
}

/** Делает имя файла безопасным для файловой системы. */
export function sanitizeFileName(title: string): string {
  return title.replace(/[/\\]/g, "_");
}
