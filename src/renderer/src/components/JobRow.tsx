import { useEffect, useRef, useState } from "react";
import type { Job } from "@shared/types";
import { isErrorCode } from "@shared/types";
import { formatBytes, formatDate } from "@/lib/format";
import { copyText } from "@/lib/clipboard";
import { useMessages } from "@/hooks/useMessages";
import { JobProgressBar } from "./JobProgressBar";
import { JobActions } from "./JobActions";

interface JobRowProps {
  job: Job;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: (filePath: string) => void;
  onRetry: (job: Job) => void;
}

export function JobRow({
  job,
  onCancel,
  onDelete,
  onReveal,
  onRetry,
}: JobRowProps) {
  const m = useMessages();
  const errorLabel =
    m.labels.error[isErrorCode(job.error) ? job.error : "unknown"];
  // Фидбек кнопки «Скопировать»: галочка на 2 с + скрытый live-статус
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  const handleCopy = async () => {
    // Копируется ровно отображаемый текст: «Ярлык — деталь»
    const text = job.errorDetail
      ? `${errorLabel} — ${job.errorDetail}`
      : errorLabel;
    if (!(await copyText(text))) return;
    setCopied(true);
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <tr className="hover:bg-surface-2 transition-colors">
      <td className={`max-w-xs px-4 py-3 ${job.playlist ? "pl-10" : ""}`}>
        <div className="flex items-center gap-2">
          {job.playlist && (
            <span
              className="text-ink-4 shrink-0 text-xs tabular-nums"
              title={m.playlist.indexBadge(job.playlist.index)}
            >
              {String(job.playlist.index).padStart(2, "0")}
            </span>
          )}
          <p
            className="text-ink selectable truncate font-medium"
            title={job.title ?? job.id}
          >
            {job.title ?? job.id}
          </p>
          {job.status === "done" && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                job.audioOnly
                  ? "bg-accent-2/15 text-accent-2"
                  : "bg-accent/15 text-accent-hover"
              }`}
            >
              {job.audioOnly ? "MP3" : m.job.videoBadge}
            </span>
          )}
          {job.status === "done" && (
            <span className="bg-surface-3 text-ink-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium">
              {job.audioOnly
                ? m.labels.audioQuality[job.audioQuality]
                : m.labels.videoQuality[job.videoQuality]}
            </span>
          )}
        </div>
        {(job.status === "pending" || job.status === "processing") && (
          <JobProgressBar job={job} />
        )}
        {job.status === "error" && (
          <div className="mt-2 flex items-start gap-1.5">
            <p className="text-danger selectable text-sm">
              {errorLabel}
              {job.errorDetail && (
                <span className="text-ink-3"> — {job.errorDetail}</span>
              )}
            </p>
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label={m.job.copyError}
              className="text-ink-3 hover:text-ink-2 shrink-0 cursor-pointer rounded-md p-1 transition-colors"
            >
              {copied ? (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8.5l3.5 3.5L13 5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path d="M5 15V5a2 2 0 012-2h10" />
                </svg>
              )}
            </button>
            {copied && (
              <span role="status" className="sr-only">
                {m.job.copied}
              </span>
            )}
          </div>
        )}
        {job.status === "cancelled" && (
          <p className="text-ink-3 selectable mt-2 text-sm">{errorLabel}</p>
        )}
      </td>

      <td className="text-ink-3 px-4 py-3 whitespace-nowrap">
        {/* Для задач плейлиста дата — в шапке группы, не дублируем */}
        {job.playlist ? "—" : formatDate(job.createdAt, m)}
      </td>
      <td className="text-ink-3 px-4 py-3 whitespace-nowrap">
        {job.status === "done" ? formatBytes(job.fileSize, m) : "—"}
      </td>
      <td className="px-4 py-3">
        <JobActions
          job={job}
          onCancel={onCancel}
          onDelete={onDelete}
          onReveal={onReveal}
          onRetry={onRetry}
        />
      </td>
    </tr>
  );
}
