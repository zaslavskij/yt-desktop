import { create } from "zustand";
import type { Job } from "@shared/types";
import { ipc } from "@/lib/ipc";

type JobsState = {
  jobs: Job[];
  loading: boolean;
  fetchJobs: () => Promise<void>;
  addJob: (
    url: string,
    audioOnly?: boolean,
    videoQuality?: string,
    videoHeight?: number | null,
    audioQuality?: string,
  ) => Promise<void>;
  cancelJob: (id: string) => Promise<void>;
  deleteJob: (id: string) => Promise<void>;
  updateJob: (job: Job) => void;
};

export const useJobsStore = create<JobsState>((set, get) => ({
  jobs: [],
  loading: false,

  fetchJobs: async () => {
    set({ loading: true });
    try {
      const jobs = await ipc.jobs.list();
      set({ jobs });
    } finally {
      set({ loading: false });
    }
  },

  addJob: async (
    url,
    audioOnly = false,
    videoQuality = "max",
    videoHeight = null,
    audioQuality = "high",
  ) => {
    const job = await ipc.jobs.create({
      url,
      audioOnly,
      videoQuality,
      videoHeight,
      audioQuality,
    });
    get().updateJob(job);
  },

  cancelJob: async (id) => {
    await ipc.jobs.cancel(id);
  },

  deleteJob: async (id) => {
    await ipc.jobs.delete(id);
    set({ jobs: get().jobs.filter((j) => j.id !== id) });
  },

  updateJob: (job) => {
    const jobs = get().jobs;
    const idx = jobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) {
      const next = [...jobs];
      next[idx] = job;
      set({ jobs: next });
    } else {
      set({ jobs: [job, ...jobs] });
    }
  },
}));
