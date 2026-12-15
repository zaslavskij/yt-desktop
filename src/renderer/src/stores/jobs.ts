import { create } from "zustand";
import type { CreateJobInput, CreateJobsInput, Job } from "@shared/types";
import { ipc } from "@/lib/ipc";

type JobsState = {
  jobs: Job[];
  loading: boolean;
  fetchJobs: () => Promise<void>;
  addJob: (input: CreateJobInput) => Promise<void>;
  /** Разворачивает плейлист в N задач (jobs:createMany). */
  addJobs: (input: CreateJobsInput) => Promise<Job[]>;
  cancelJob: (id: string) => Promise<void>;
  deleteJob: (id: string) => Promise<void>;
  updateJob: (job: Job) => void;
  removeJob: (id: string) => void;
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

  addJob: async (input) => {
    const job = await ipc.jobs.create(input);
    get().updateJob(job);
  },

  addJobs: async (input) => {
    const created = await ipc.jobs.createMany(input);
    for (const job of created) get().updateJob(job);
    return created;
  },

  cancelJob: async (id) => {
    await ipc.jobs.cancel(id);
  },

  deleteJob: async (id) => {
    await ipc.jobs.delete(id);
    get().removeJob(id);
  },

  removeJob: (id) => {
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
