import { useEffect, useRef, useCallback } from "react";
import { ipc } from "@/lib/ipc";
import { useJobsStore } from "@/stores/jobs";
import { useSettingsStore } from "@/stores/settings";
import DownloadForm from "@/components/DownloadForm";
import { JobsTable } from "@/components/JobsTable";
import { EmptyState } from "@/components/EmptyState";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function App() {
  const {
    jobs,
    fetchJobs,
    addJob,
    cancelJob,
    deleteJob,
    updateJob,
    removeJob,
  } = useJobsStore();
  const loadSettings = useSettingsStore((s) => s.load);
  const downloadsRef = useRef<HTMLElement>(null);

  // Загрузить задачи и настройки (в т.ч. тему) при старте
  useEffect(() => {
    fetchJobs();
    loadSettings();
  }, [fetchJobs, loadSettings]);

  // Подписка на обновления из main-процесса
  useEffect(() => {
    const unsubUpdated = ipc.jobs.onUpdated((job) => updateJob(job));
    const unsubDeleted = ipc.jobs.onDeleted((id) => removeJob(id));
    return () => {
      unsubUpdated();
      unsubDeleted();
    };
  }, [updateJob, removeJob]);

  const handleSubmitted = useCallback(() => {
    downloadsRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
    downloadsRef.current?.focus();
  }, []);

  const handleReveal = (filePath: string) => {
    ipc.files.reveal(filePath);
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <header className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-ink text-2xl font-bold">YT Desktop</h1>
          <p className="text-ink-3 mt-1 text-sm">Загрузчик видео</p>
        </div>
        <ThemeToggle />
      </header>

      <section className="border-line bg-surface mb-8 rounded-xl border p-6 shadow-sm">
        <DownloadForm onSubmit={addJob} onSubmitted={handleSubmitted} />
      </section>

      <section
        ref={downloadsRef}
        tabIndex={-1}
        className="scroll-mt-8 outline-none"
      >
        <h2 className="text-ink mb-6 text-lg font-semibold">Загрузки</h2>
        {jobs.length === 0 ? (
          <EmptyState />
        ) : (
          <JobsTable
            jobs={jobs}
            onCancel={cancelJob}
            onDelete={deleteJob}
            onReveal={handleReveal}
          />
        )}
      </section>
    </div>
  );
}
