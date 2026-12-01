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

/** Делает имя файла безопасным для файловой системы (macOS/Windows). */
export function sanitizeFileName(title: string): string {
  const cleaned = title
    .replace(/[/\\:*?"<>|]/g, "_") // запрещённые символы путей
    // eslint-disable-next-line no-control-regex -- управляющие символы намеренно вырезаются
    .replace(/[\u0000-\u001f\u007f]/g, "") // управляющие символы
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, ""); // ведущие точки («скрытые» файлы)
  return (cleaned || "video").slice(0, 200);
}

/**
 * Переименовывает скачанный файл `${jobId}.*` в человекочитаемое имя по
 * заголовку («Заголовок.mp4»). При коллизии добавляет суффикс « (2)», « (3)»….
 * Возвращает итоговый путь; если переименовать не удалось — исходный.
 */
export function renameDownloadedFile(
  downloadsDir: string,
  downloadedFile: string,
  title: string,
): string {
  const from = path.join(downloadsDir, downloadedFile);
  const ext = path.extname(downloadedFile);
  const base = sanitizeFileName(title);
  let target = path.join(downloadsDir, `${base}${ext}`);
  if (target === from) return from;
  // Файл с таким именем уже есть → «Имя (2).ext», «Имя (3).ext», …
  for (let n = 2; fs.existsSync(target); n += 1) {
    target = path.join(downloadsDir, `${base} (${n})${ext}`);
  }
  try {
    fs.renameSync(from, target);
    return target;
  } catch {
    return from; // не удалось переименовать — оставляем имя задачи
  }
}
