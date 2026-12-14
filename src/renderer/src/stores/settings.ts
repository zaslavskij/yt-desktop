import { create } from "zustand";
import type {
  AppSettings,
  VideoQuality,
  AudioQuality,
  Theme,
  Language,
  CookiesBrowser,
} from "@shared/types";
import { detectLanguage } from "@shared/i18n";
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
  setLanguage: (l: Language) => Promise<void>;
  setCookiesFromBrowser: (b: CookiesBrowser | null) => Promise<void>;
  setCookiesFile: (f: string | null) => Promise<void>;
};

/** Таймер снятия transition-окна темы (защита от быстрых кликов). */
let themeAnimTimer: number | undefined;

export const useSettingsStore = create<SettingsState>()((set) => ({
  downloadsDir: "",
  videoQuality: "max",
  audioQuality: "high",
  audioOnly: false,
  theme: "system",
  // Начальное значение — из локали renderer (без вспышки чужого языка
  // до загрузки настроек); затем перекрывается load() из settings.json
  language: detectLanguage(
    typeof navigator !== "undefined" ? navigator.language : undefined,
  ),
  cookiesFromBrowser: null,
  cookiesFile: null,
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
    // Плавное переключение темы: включаем transition-окно ДО IPC — тема
    // применяется в main через nativeTheme, media-query переключается
    // асинхронно, поэтому transition должен быть активен в момент смены
    // значений CSS-переменных. Снимаем класс через 400 мс (с запасом
    // поверх анимации в 300 мс).
    const root = document.documentElement;
    root.classList.add("theme-anim");
    window.clearTimeout(themeAnimTimer);
    const s = await ipc.settings.set({ theme: t });
    set(s);
    themeAnimTimer = window.setTimeout(() => {
      root.classList.remove("theme-anim");
    }, 400);
  },

  setLanguage: async (l) => {
    const s = await ipc.settings.set({ language: l });
    set(s);
  },

  setCookiesFromBrowser: async (b) => {
    // Взаимоисключение с файлом cookies.txt: браузер и файл — альтернативы
    // (файл приоритетнее, поэтому выбор браузера сбрасывает файл)
    const s = await ipc.settings.set(
      b
        ? { cookiesFromBrowser: b, cookiesFile: null }
        : { cookiesFromBrowser: null },
    );
    set(s);
  },

  setCookiesFile: async (f) => {
    // Взаимоисключение с браузером: файл приоритетнее, браузер сбрасывается
    const s = await ipc.settings.set(
      f ? { cookiesFile: f, cookiesFromBrowser: null } : { cookiesFile: null },
    );
    set(s);
  },
}));
