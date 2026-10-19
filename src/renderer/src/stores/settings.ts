import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppSettings, VideoQuality, AudioQuality } from "@shared/types";
import { ipc } from "@/lib/ipc";

type SettingsState = AppSettings & {
  loaded: boolean;
  load: () => Promise<void>;
  setDownloadsDir: (dir: string) => Promise<void>;
  setVideoQuality: (q: VideoQuality) => Promise<void>;
  setAudioQuality: (q: AudioQuality) => Promise<void>;
  setAudioOnly: (v: boolean) => Promise<void>;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      downloadsDir: "~/Downloads",
      videoQuality: "best",
      audioQuality: "high",
      audioOnly: false,
      loaded: false,

      load: async () => {
        const s = await ipc.settings.get();
        set({ ...s, loaded: true });
      },

      setDownloadsDir: async (dir) => {
        const s = await ipc.settings.set({ downloadsDir: dir });
        set(s);
      },

      setVideoQuality: async (q) => {
        const s = await ipc.settings.set({ videoQuality: q });
        set(s);
      },

      setAudioQuality: async (q) => {
        const s = await ipc.settings.set({ audioQuality: q });
        set(s);
      },

      setAudioOnly: async (v) => {
        const s = await ipc.settings.set({ audioOnly: v });
        set(s);
      },
    }),
    { name: "yt-desktop-settings" },
  ),
);
