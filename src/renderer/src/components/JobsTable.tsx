import type { Job, PlaylistRef } from "@shared/types";
import { useMessages } from "@/hooks/useMessages";
import { JobRow } from "./JobRow";
import { PlaylistGroup } from "./PlaylistGroup";

interface JobsTableProps {
  jobs: Job[];
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  onReveal: (filePath: string) => void;
  onRetry: (job: Job) => void;
}

/** Элемент таблицы: одиночная задача или группа плейлиста. */
type TableItem =
  | { kind: "single"; job: Job }
  | { kind: "group"; playlist: PlaylistRef; jobs: Job[] };

/**
 * Группирует задачи в плейлисты: группа занимает одну позицию в списке
 * (по самой свежей задаче), внутри — порядок плейлиста (по playlist.index).
 */
function groupJobs(jobs: Job[]): TableItem[] {
  const items: TableItem[] = [];
  const groupPos = new Map<string, number>();
  for (const job of jobs) {
    const ref = job.playlist;
    if (!ref) {
      items.push({ kind: "single", job });
      continue;
    }
    const pos = groupPos.get(ref.id);
    if (pos === undefined) {
      groupPos.set(ref.id, items.length);
      items.push({ kind: "group", playlist: ref, jobs: [job] });
    } else {
      const item = items[pos];
      if (item.kind === "group") item.jobs.push(job);
    }
  }
  for (const item of items) {
    if (item.kind === "group") {
      item.jobs.sort(
        (a, b) => (a.playlist?.index ?? 0) - (b.playlist?.index ?? 0),
      );
    }
  }
  return items;
}

export function JobsTable({
  jobs,
  onCancel,
  onDelete,
  onReveal,
  onRetry,
}: JobsTableProps) {
  const m = useMessages();
  return (
    <div className="border-line overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <caption className="sr-only">{m.job.tableCaption}</caption>
        <thead>
          <tr className="border-line bg-surface-2 text-ink-2 border-b text-left text-xs font-medium tracking-wide uppercase">
            <th scope="col" className="px-4 py-3">
              {m.job.tableTitle}
            </th>
            <th scope="col" className="px-4 py-3 whitespace-nowrap">
              {m.job.tableDate}
            </th>
            <th scope="col" className="px-4 py-3">
              {m.job.tableSize}
            </th>
            <th scope="col" className="px-4 py-3">
              {m.job.tableActions}
            </th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {groupJobs(jobs).map((item) =>
            item.kind === "single" ? (
              <JobRow
                key={item.job.id}
                job={item.job}
                onCancel={onCancel}
                onDelete={onDelete}
                onReveal={onReveal}
                onRetry={onRetry}
              />
            ) : (
              <PlaylistGroup
                key={item.playlist.id}
                playlist={item.playlist}
                jobs={item.jobs}
                onCancel={onCancel}
                onDelete={onDelete}
                onReveal={onReveal}
                onRetry={onRetry}
              />
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
