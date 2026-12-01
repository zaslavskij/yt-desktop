import type { Job } from "@shared/types";
import { isErrorCode } from "@shared/types";
import { formatBytes, formatDate } from "@/lib/format";
import { ERROR_LABELS, VIDEO_QUALITY_LABELS } from "@/lib/labels";
import { JobProgressBar } from "./JobProgressBar";
import { JobActions } from "./JobActions";

interface JobRowProps {
  job: Job;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: (filePath: string) => void;
}

export function JobRow({ job, onCancel, onDelete, onReveal }: JobRowProps) {
  const errorLabel =
    ERROR_LABELS[isErrorCode(job.error) ? job.error : "unknown"] ?? job.error;

  return (
    <tr className="hover:bg-surface-2 transition-colors">
      <td className="max-w-xs px-4 py-3">
        <div className="flex items-center gap-2">
          <p className="text-ink truncate font-medium">{job.title ?? job.id}</p>
          {job.status === "done" && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                job.audioOnly
                  ? "bg-accent-2/15 text-accent-2"
                  : "bg-accent/15 text-accent-hover"
              }`}
            >
              {job.audioOnly ? "MP3" : "Видео"}
            </span>
          )}
          {job.status === "done" && (
            <span className="bg-surface-3 text-ink-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium">
              {job.audioOnly
                ? job.audioQuality === "low"
                  ? "Низкое"
                  : "Высокое"
                : (VIDEO_QUALITY_LABELS[job.videoQuality] ?? job.videoQuality)}
            </span>
          )}
        </div>
        {(job.status === "pending" || job.status === "processing") && (
          <JobProgressBar job={job} />
        )}
        {job.status === "error" && (
          <p className="text-danger mt-2 truncate text-sm">
            {errorLabel}
            {job.errorDetail && (
              <span className="text-ink-3"> — {job.errorDetail}</span>
            )}
          </p>
        )}
        {job.status === "cancelled" && (
          <p className="text-ink-3 mt-2 truncate text-sm">{errorLabel}</p>
        )}
      </td>

      <td className="text-ink-3 px-4 py-3 whitespace-nowrap">
        {formatDate(job.createdAt)}
      </td>
      <td className="text-ink-3 px-4 py-3 whitespace-nowrap">
        {job.status === "done" ? formatBytes(job.fileSize) : "—"}
      </td>
      <td className="px-4 py-3">
        <JobActions
          job={job}
          onCancel={onCancel}
          onDelete={onDelete}
          onReveal={onReveal}
        />
      </td>
    </tr>
  );
}
