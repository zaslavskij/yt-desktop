import type { Job } from "@shared/types";

export function JobProgressBar({ job }: { job: Job }) {
  const isPending = job.status === "pending";

  const label = isPending
    ? "В очереди"
    : job.progress === 100
      ? "Обработка…"
      : `${job.progress}%`;

  return (
    <div className="mt-2">
      <div className="mb-2 flex justify-between text-sm text-gray-500">
        <span>{label}</span>
        {job.speed && <span>{job.speed}</span>}
      </div>

      {isPending ? (
        <div className="flex items-center gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="inline-block h-1.5 w-1.5 rounded-full bg-gray-400"
              style={{
                animation: `pulse-indeterminate 1.4s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
      ) : (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${job.progress}%`,
              background: "linear-gradient(90deg, #3b82f6, #8b5cf6, #3b82f6)",
              backgroundSize: "200% 100%",
              animation: "gradient-slide 3s ease infinite",
            }}
          />
        </div>
      )}
    </div>
  );
}
