import { useMessages } from "@/hooks/useMessages";

export function EmptyState() {
  const m = useMessages();
  return (
    <div className="text-ink-3 flex flex-col items-center justify-center py-12">
      <svg
        className="mb-4 h-12 w-12"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
        />
      </svg>
      <p>{m.empty.title}</p>
      <p className="mt-1 text-sm">{m.empty.hint}</p>
    </div>
  );
}
