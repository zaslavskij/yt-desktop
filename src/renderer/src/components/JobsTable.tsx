import type { Job } from "@shared/types";
import { useMessages } from "@/hooks/useMessages";
import { JobRow } from "./JobRow";

interface JobsTableProps {
  jobs: Job[];
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: (filePath: string) => void;
}

export function JobsTable({
  jobs,
  onCancel,
  onDelete,
  onReveal,
}: JobsTableProps) {
  const m = useMessages();
  return (
    <div className="border-line overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-line bg-surface-2 text-ink-2 border-b text-left text-xs font-medium tracking-wide uppercase">
            <th className="px-4 py-3">{m.job.tableTitle}</th>
            <th className="px-4 py-3 whitespace-nowrap">{m.job.tableDate}</th>
            <th className="px-4 py-3">{m.job.tableSize}</th>
            <th className="px-4 py-3">{m.job.tableActions}</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {jobs.map((job) => (
            <JobRow
              key={job.id}
              job={job}
              onCancel={onCancel}
              onDelete={onDelete}
              onReveal={onReveal}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
