import { useEffect, useState } from "react";
import type { Job, PlaylistRef } from "@shared/types";
import { useMessages } from "@/hooks/useMessages";
import { JobRow } from "./JobRow";

/** Сброс подтверждения удаления, чтобы кнопка не «залипала» (мс). */
const CONFIRM_RESET_MS = 4000;

interface PlaylistGroupProps {
  playlist: PlaylistRef;
  /** Задачи группы, отсортированные по порядку плейлиста. */
  jobs: Job[];
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: (filePath: string) => void;
  onRetry: (job: Job) => void;
}

/**
 * Строки таблицы для плейлиста: сворачиваемая шапка группы с агрегатным
 * прогрессом и действиями (отменить все / повторить ошибки / удалить)
 * + строки задач (JobRow) под ней.
 */
export function PlaylistGroup({
  playlist,
  jobs,
  onCancel,
  onDelete,
  onReveal,
  onRetry,
}: PlaylistGroupProps) {
  const m = useMessages();
  const [collapsed, setCollapsed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!confirmingDelete) return;
    const t = setTimeout(() => setConfirmingDelete(false), CONFIRM_RESET_MS);
    return () => clearTimeout(t);
  }, [confirmingDelete]);

  const done = jobs.filter((j) => j.status === "done").length;
  const total = jobs.length;
  const hasActive = jobs.some(
    (j) => j.status === "pending" || j.status === "processing",
  );
  const hasRetryable = jobs.some(
    (j) => j.status === "error" || j.status === "cancelled",
  );
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <>
      <tr className="bg-surface-2">
        <td colSpan={4} className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {/* Свернуть/развернуть: заголовок + агрегатный прогресс */}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
              aria-label={m.playlist.groupToggle}
              className="text-ink hover:text-ink-2 flex min-w-0 cursor-pointer items-center gap-2"
            >
              <span
                className="text-ink-3 shrink-0 text-xs transition-transform"
                style={{
                  transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)",
                }}
                aria-hidden="true"
              >
                ▼
              </span>
              <span className="selectable truncate font-medium">
                {playlist.title}
              </span>
            </button>
            <span className="text-ink-3 shrink-0 text-sm tabular-nums">
              {m.playlist.groupProgress(done, total)}
            </span>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
              aria-label={playlist.title}
              className="bg-surface-3 h-1.5 min-w-16 flex-1 overflow-hidden rounded-full"
            >
              <div
                className="bg-accent h-full rounded-full transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>

            {/* Групповые действия */}
            <div className="ml-auto flex items-center gap-2">
              {hasActive && (
                <button
                  type="button"
                  onClick={() =>
                    jobs.forEach((j) => {
                      if (j.status === "pending" || j.status === "processing")
                        onCancel(j.id);
                    })
                  }
                  className="border-danger/30 text-danger hover:bg-danger/10 cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors"
                >
                  {m.playlist.groupCancelAll}
                </button>
              )}
              {hasRetryable && (
                <button
                  type="button"
                  onClick={() =>
                    jobs.forEach((j) => {
                      if (j.status === "error" || j.status === "cancelled")
                        onRetry(j);
                    })
                  }
                  className="border-line text-ink-2 hover:bg-surface-3 cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors"
                >
                  {m.playlist.groupRetryFailed}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (confirmingDelete) {
                    setConfirmingDelete(false);
                    jobs.forEach((j) => onDelete(j.id));
                  } else {
                    setConfirmingDelete(true);
                  }
                }}
                onBlur={() => setConfirmingDelete(false)}
                className={
                  confirmingDelete
                    ? "border-danger bg-danger text-ink-inverse cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors"
                    : "border-line text-ink-2 hover:border-danger/30 hover:bg-danger/10 hover:text-danger cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors"
                }
              >
                {confirmingDelete
                  ? m.playlist.groupDeleteConfirm
                  : m.playlist.groupDelete}
              </button>
            </div>
          </div>
        </td>
      </tr>
      {!collapsed &&
        jobs.map((job) => (
          <JobRow
            key={job.id}
            job={job}
            onCancel={onCancel}
            onDelete={onDelete}
            onReveal={onReveal}
            onRetry={onRetry}
          />
        ))}
    </>
  );
}
