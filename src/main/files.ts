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

/** Опции переименования для задач из плейлиста. */
export type RenameOptions = {
  /** 1-based индекс в плейлисте: префикс «01 - » сохраняет порядок. */
  indexPrefix?: number | null;
  /** Подпапка (название плейлиста); создаётся при необходимости. */
  subfolder?: string | null;
};

/**
 * Переименовывает скачанный файл `${jobId}.*` в человекочитаемое имя по
 * заголовку («Заголовок.mp4»). Для плейлиста: подпапка + префикс индекса
 * («Плейлист/01 - Заголовок.mp4»). При коллизии добавляет суффикс « (2)»,
 * « (3)»…. Возвращает итоговый путь; если переименовать не удалось — исходный.
 */
export function renameDownloadedFile(
  downloadsDir: string,
  downloadedFile: string,
  title: string,
  opts: RenameOptions = {},
): string {
  const from = path.join(downloadsDir, downloadedFile);
  const ext = path.extname(downloadedFile);
  const indexPrefix =
    typeof opts.indexPrefix === "number" && opts.indexPrefix > 0
      ? `${String(opts.indexPrefix).padStart(2, "0")} - `
      : "";
  const base = `${indexPrefix}${sanitizeFileName(title)}`;
  const subfolder = opts.subfolder ? sanitizeFileName(opts.subfolder) : "";
  const targetDir = subfolder
    ? path.join(downloadsDir, subfolder)
    : downloadsDir;
  if (subfolder) {
    try {
      fs.mkdirSync(targetDir, { recursive: true });
    } catch {
      /* каталог не создаётся — оставляем файл в корне */
    }
  }
  let target = path.join(targetDir, `${base}${ext}`);
  if (target === from) return from;
  // Файл с таким именем уже есть → «Имя (2).ext», «Имя (3).ext», …
  for (let n = 2; fs.existsSync(target); n += 1) {
    target = path.join(targetDir, `${base} (${n})${ext}`);
  }
  try {
    fs.renameSync(from, target);
    return target;
  } catch {
    return from; // не удалось переименовать — оставляем имя задачи
  }
}
