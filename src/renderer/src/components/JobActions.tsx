import { useEffect, useState } from "react";
import type { Job } from "@shared/types";
import { useMessages } from "@/hooks/useMessages";

interface JobActionsProps {
  job: Job;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: (filePath: string) => void;
  onRetry: (job: Job) => void;
}

/** Сброс подтверждения удаления, чтобы кнопка не «залипала» (мс). */
const CONFIRM_RESET_MS = 4000;

export function JobActions({
  job,
  onCancel,
  onDelete,
  onReveal,
  onRetry,
}: JobActionsProps) {
  const m = useMessages();
  // Двухшаговое удаление: первый клик — «Точно удалить?», второй — удаление
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isActive = job.status === "pending" || job.status === "processing";
  const canRetry = job.status === "error" || job.status === "cancelled";

  useEffect(() => {
    if (!confirmingDelete) return;
    const t = setTimeout(() => setConfirmingDelete(false), CONFIRM_RESET_MS);
    return () => clearTimeout(t);
  }, [confirmingDelete]);

  return (
    <div className="flex items-center gap-2">
      {job.status === "done" && job.filePath && (
        <button
          onClick={() => onReveal(job.filePath!)}
          className="bg-accent-solid hover:bg-accent-solid-hover cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium text-white transition-colors"
        >
          {m.job.showInFinder}
        </button>
      )}
      {canRetry && (
        <button
          onClick={() => onRetry(job)}
          className="border-line text-ink-2 hover:bg-surface-3 cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors"
        >
          {m.job.retry}
        </button>
      )}
      {isActive ? (
        <button
          onClick={() => onCancel(job.id)}
          className="border-danger/30 text-danger hover:bg-danger/10 cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors"
        >
          {m.job.cancel}
        </button>
      ) : (
        <button
          onClick={() => {
            if (confirmingDelete) {
              setConfirmingDelete(false);
              onDelete(job.id);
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
          {confirmingDelete ? m.job.deleteConfirm : m.job.delete}
        </button>
      )}
    </div>
  );
}
