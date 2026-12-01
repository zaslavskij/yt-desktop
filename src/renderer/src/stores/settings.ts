import { create } from "zustand";
import type {
  AppSettings,
  VideoQuality,
  AudioQuality,
  Theme,
} from "@shared/types";
import { ipc } from "@/lib/ipc";

/**
 * Клиент настроек. Персист — в main-процессе (settings.json);
 * здесь только зеркало для UI, загружаемое через settings:get.
 */
type SettingsState = AppSettings & {
  loaded: boolean;
  load: () => Promise<void>;
  setDownloadsDir: (dir: string) => Promise<void>;
  setVideoQuality: (q: VideoQuality) => Promise<void>;
  setAudioQuality: (q: AudioQuality) => Promise<void>;
  setAudioOnly: (v: boolean) => Promise<void>;
  setTheme: (t: Theme) => Promise<void>;
};

export const useSettingsStore = create<SettingsState>()((set) => ({
  downloadsDir: "",
  videoQuality: "max",
  audioQuality: "high",
  audioOnly: false,
  theme: "system",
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

  setTheme: async (t) => {
    const s = await ipc.settings.set({ theme: t });
    set(s);
  },
}));
