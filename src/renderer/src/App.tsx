import { useEffect, useRef, useCallback } from "react";
import type { Job, VideoQuality, AudioQuality } from "@shared/types";
import { ipc } from "@/lib/ipc";
import { useJobsStore } from "@/stores/jobs";
import DownloadForm from "@/components/DownloadForm";
import { JobsTable } from "@/components/JobsTable";
import { EmptyState } from "@/components/EmptyState";

export default function App() {
  const { jobs, fetchJobs, addJob, cancelJob, deleteJob, updateJob } =
    useJobsStore();
  const downloadsRef = useRef<HTMLElement>(null);

  // Загрузить задачи при старте
  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Подписка на обновления из main-процесса
  useEffect(() => {
    const unsubProgress = ipc.jobs.onProgress((data) => {
      const store = useJobsStore.getState();
      const job = store.jobs.find((j) => j.id === data.jobId);
      if (job)
        updateJob({ ...job, progress: data.progress, speed: data.speed });
    });
    const unsubUpdated = ipc.jobs.onUpdated((job) => {
      updateJob(job as unknown as Job);
    });
    return () => {
      unsubProgress();
      unsubUpdated();
    };
  }, [updateJob]);

  const handleSubmit = async (
    url: string,
    audioOnly: boolean,
    videoQuality: VideoQuality,
    videoHeight: number | null,
    audioQuality: AudioQuality,
  ) => {
    await addJob(url, audioOnly, videoQuality, videoHeight, audioQuality);
  };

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
      <header className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">YT Desktop</h1>
        <p className="mt-1 text-sm text-gray-600">Загрузчик видео</p>
      </header>

      <section className="mb-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <DownloadForm onSubmit={handleSubmit} onSubmitted={handleSubmitted} />
      </section>

      <section ref={downloadsRef} tabIndex={-1} className="outline-none">
        <h2 className="mb-6 text-lg font-semibold text-gray-900">Загрузки</h2>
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
