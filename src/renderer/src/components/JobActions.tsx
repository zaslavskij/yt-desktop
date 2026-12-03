import type { Job } from "@shared/types";
import { useMessages } from "@/hooks/useMessages";

interface JobActionsProps {
  job: Job;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: (filePath: string) => void;
}

export function JobActions({
  job,
  onCancel,
  onDelete,
  onReveal,
}: JobActionsProps) {
  const m = useMessages();
  const isActive = job.status === "pending" || job.status === "processing";

  return (
    <div className="flex items-center gap-2">
      {job.status === "done" && job.filePath && (
        <button
          onClick={() => onReveal(job.filePath!)}
          className="bg-accent hover:bg-accent-hover cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium text-white transition-colors"
        >
          {m.job.showInFinder}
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
          onClick={() => onDelete(job.id)}
          className="border-line text-ink-2 hover:border-danger/30 hover:bg-danger/10 hover:text-danger cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors"
        >
          {m.job.delete}
        </button>
      )}
    </div>
  );
}
