import type { Job } from "@shared/types";
import { useMessages } from "@/hooks/useMessages";

export function JobProgressBar({ job }: { job: Job }) {
  const m = useMessages();
  const isPending = job.status === "pending";

  const label = isPending
    ? m.job.queued
    : job.progress === 100
      ? m.job.processing
      : `${job.progress}%`;

  return (
    <div className="mt-2">
      <div className="text-ink-3 mb-2 flex justify-between text-sm">
        <span>{label}</span>
        {job.speed && <span>{job.speed}</span>}
      </div>

      {isPending ? (
        <div className="flex items-center gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="bg-ink-4 inline-block h-1.5 w-1.5 rounded-full"
              style={{
                animation: `pulse-indeterminate 1.4s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
      ) : (
        <div className="bg-line h-1.5 w-full overflow-hidden rounded-full">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${job.progress}%`,
              background:
                "linear-gradient(90deg, var(--color-accent), var(--color-accent-2), var(--color-accent))",
              backgroundSize: "200% 100%",
              animation: "gradient-slide 3s ease infinite",
            }}
          />
        </div>
      )}
    </div>
  );
}
