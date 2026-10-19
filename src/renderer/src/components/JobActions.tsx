import type { Job } from "@shared/types";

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
  const isActive = job.status === "pending" || job.status === "processing";

  return (
    <div className="flex items-center gap-2">
      {job.status === "done" && job.filePath && (
        <button
          onClick={() => onReveal(job.filePath!)}
          className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
        >
          Показать в Finder
        </button>
      )}
      {isActive ? (
        <button
          onClick={() => onCancel(job.id)}
          className="cursor-pointer rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
        >
          Отмена
        </button>
      ) : (
        <button
          onClick={() => onDelete(job.id)}
          className="cursor-pointer rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
        >
          Удалить
        </button>
      )}
    </div>
  );
}
