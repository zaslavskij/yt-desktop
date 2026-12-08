import { ipc } from "@/lib/ipc";
import { useSettingsStore } from "@/stores/settings";
import { useMessages } from "@/hooks/useMessages";

/** Последний сегмент пути (без node path — renderer в sandbox). */
function dirBaseName(dir: string): string {
  return dir.split("/").filter(Boolean).pop() ?? dir;
}

/**
 * Папка загрузок: показывает текущий путь и открывает нативный диалог
 * выбора (files:pickDir). Выбор персистится сразу через settings:set
 * (см. stores/settings.setDownloadsDir).
 */
export function DownloadsDirSelect() {
  const downloadsDir = useSettingsStore((s) => s.downloadsDir);
  const setDownloadsDir = useSettingsStore((s) => s.setDownloadsDir);
  const m = useMessages();

  const handleChange = async () => {
    const dir = await ipc.files.pickDir();
    if (dir) await setDownloadsDir(dir);
  };

  return (
    <div className="border-line bg-surface flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="text-ink-3 shrink-0"
        >
          <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
        </svg>
        <span className="text-ink-2 text-sm font-medium">
          {m.downloadsDir.label}
        </span>
        <span
          className="text-ink-3 truncate text-sm"
          title={downloadsDir || undefined}
        >
          {dirBaseName(downloadsDir)}
        </span>
      </div>
      <button
        type="button"
        onClick={() => void handleChange()}
        className="border-line-strong text-ink-2 hover:bg-surface-3 shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors"
      >
        {m.downloadsDir.change}
      </button>
    </div>
  );
}
