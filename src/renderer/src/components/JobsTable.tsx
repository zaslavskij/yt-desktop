import type { Job } from "@shared/types";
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
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-medium tracking-wide text-gray-600 uppercase">
            <th className="px-4 py-3">Название</th>
            <th className="px-4 py-3 whitespace-nowrap">Дата</th>
            <th className="px-4 py-3">Размер</th>
            <th className="px-4 py-3">Действия</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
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
