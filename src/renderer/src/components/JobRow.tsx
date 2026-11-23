import type { Job, VideoQuality } from "@shared/types";
import { isErrorCode } from "@shared/types";
import { formatBytes, formatDate, ERROR_LABELS } from "@/lib/ipc";
import { JobProgressBar } from "./JobProgressBar";
import { JobActions } from "./JobActions";

const VIDEO_QUALITY_LABELS: Record<VideoQuality, string> = {
  max: "Максимальное",
  medium: "Среднее",
  min: "Минимальное",
};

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
    <tr className="transition-colors hover:bg-gray-50">
      <td className="max-w-xs px-4 py-3">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium text-gray-900">
            {job.title ?? job.id}
          </p>
          {job.status === "done" && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                job.audioOnly
                  ? "bg-purple-100 text-purple-700"
                  : "bg-blue-100 text-blue-700"
              }`}
            >
              {job.audioOnly ? "MP3" : "Видео"}
            </span>
          )}
          {job.status === "done" && (
            <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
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
          <p className="mt-1 truncate text-sm text-red-600">
            {errorLabel}
            {job.errorDetail && (
              <span className="text-gray-500"> — {job.errorDetail}</span>
            )}
          </p>
        )}
        {job.status === "cancelled" && (
          <p className="mt-1 truncate text-sm text-gray-500">{errorLabel}</p>
        )}
      </td>

      <td className="px-4 py-3 whitespace-nowrap text-gray-600">
        {formatDate(job.createdAt)}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-gray-600">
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
