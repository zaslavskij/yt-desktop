import { useEffect, useRef, useCallback } from "react";
import type { CreateJobInput, Job } from "@shared/types";
import { ipc } from "@/lib/ipc";
import { useJobsStore } from "@/stores/jobs";
import { useSettingsStore } from "@/stores/settings";
import { useMessages } from "@/hooks/useMessages";
import DownloadForm from "@/components/DownloadForm";
import { JobsTable } from "@/components/JobsTable";
import { EmptyState } from "@/components/EmptyState";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageSelect } from "@/components/LanguageSelect";
import { CookiesSelect } from "@/components/CookiesSelect";
import { DownloadsDirSelect } from "@/components/DownloadsDirSelect";
import { AppFooter } from "@/components/AppFooter";

export default function App() {
  const {
    jobs,
    fetchJobs,
    addJob,
    addJobs,
    cancelJob,
    deleteJob,
    updateJob,
    removeJob,
  } = useJobsStore();
  const loadSettings = useSettingsStore((s) => s.load);
  const language = useSettingsStore((s) => s.language);
  const m = useMessages();
  const downloadsRef = useRef<HTMLElement>(null);

  // Загрузить задачи и настройки (в т.ч. тему и язык) при старте
  useEffect(() => {
    fetchJobs();
    loadSettings();
  }, [fetchJobs, loadSettings]);

  // Язык документа — для скринридеров и :lang-селекторов
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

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
    // Уважаем prefers-reduced-motion: без плавной прокрутки
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    downloadsRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
    downloadsRef.current?.focus();
  }, []);

  const handleReveal = (filePath: string) => {
    ipc.files.reveal(filePath);
  };

  // Повтор ошибавшейся/отменённой задачи — теми же параметрами
  // (title и playlist сохраняются: повтор остаётся в группе плейлиста)
  const handleRetry = (job: Job) => {
    const input: CreateJobInput = {
      url: job.url,
      audioOnly: job.audioOnly,
      videoQuality: job.videoQuality,
      videoHeight: job.videoHeight,
      audioQuality: job.audioQuality,
      title: job.title,
      playlist: job.playlist,
    };
    void addJob(input);
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <header className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-ink text-2xl font-bold">YT Desktop</h1>
          <p className="text-ink-3 mt-1 text-sm">{m.app.tagline}</p>
        </div>
        {/* items-start: подписи над контролами выровнены по верху */}
        <div className="flex items-start gap-3">
          <ThemeToggle />
          <LanguageSelect />
          <CookiesSelect />
        </div>
      </header>

      <section className="border-line bg-surface mb-8 rounded-xl border p-6 shadow-sm">
        <DownloadForm
          onSubmit={addJob}
          onSubmitMany={addJobs}
          onSubmitted={handleSubmitted}
        />
      </section>

      {/* Папка загрузок: текущий путь + нативный диалог выбора */}
      <div className="mb-8">
        <DownloadsDirSelect />
      </div>

      <section
        ref={downloadsRef}
        tabIndex={-1}
        className="scroll-mt-8 outline-none"
      >
        <h2 className="text-ink mb-6 text-lg font-semibold">
          {m.app.downloadsTitle}
        </h2>
        {jobs.length === 0 ? (
          <EmptyState />
        ) : (
          <JobsTable
            jobs={jobs}
            onCancel={cancelJob}
            onDelete={deleteJob}
            onReveal={handleReveal}
            onRetry={handleRetry}
          />
        )}
      </section>

      <AppFooter />
    </div>
  );
}
