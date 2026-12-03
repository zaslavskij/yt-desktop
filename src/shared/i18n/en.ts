/**
 * Каталог сообщений на английском. Тип Messages (выведен из ru.ts)
 * гарантирует полный паритет ключей и сигнатур интерполяции.
 */
import type { Messages } from "./ru";

export const en: Messages = {
  app: {
    tagline: "Video downloader",
    downloadsTitle: "Downloads",
    version: (v: string) => `Version ${v}`,
  },
  empty: {
    title: "No downloads yet",
    hint: "Paste a URL above to get started",
  },
  language: {
    label: "Interface language",
  },
  theme: {
    light: "Light",
    dark: "Dark",
    system: "System",
    title: (cur: string, next: string) =>
      `Theme: ${cur.toLowerCase()} (click — ${next.toLowerCase()})`,
    aria: (cur: string, next: string) =>
      `Interface theme: ${cur}. Click to switch to ${next.toLowerCase()}`,
  },
  labels: {
    error: {
      cancelled: "Cancelled",
      title_failed: "Failed to fetch title",
      download_failed: "Download failed",
      file_missing: "File not found",
      unknown: "Unknown error",
    },
    videoQuality: {
      max: "Maximum",
      medium: "Medium",
      min: "Minimum",
    },
    audioQuality: {
      high: "High",
      low: "Low",
    },
  },
  form: {
    urlLabel: "Video URL",
    probeFetch: "Fetch metadata",
    probeAnalyzing: "Analyzing…",
    probeRefresh: "Refresh",
    probeRetry: "Retry",
    toastBusy: "Please wait for the current download to finish",
    toastNeedProbe: "Enter a URL and click “Fetch metadata”",
    fetchingMetadata: "Fetching metadata…",
    error: (msg: string) => `Error: ${msg}`,
    metadataFailed: "Failed to fetch metadata",
    previewAlt: "Video preview",
    tabVideo: "Video",
    tabAudio: "Audio (MP3)",
    videoQualityLegend: "Video quality",
    audioQualityLegend: "Audio quality",
    noAudioTrack: "This video has no audio track — the file will have no sound",
    submit: "Download",
  },
  contextMenu: {
    paste: "Paste",
    clear: "Clear",
  },
  input: {
    clear: "Clear",
  },
  button: {
    loading: "Loading…",
  },
  errorBoundary: {
    message: "Something went wrong. Try reloading the app.",
    reload: "Reload",
  },
  job: {
    videoBadge: "Video",
    queued: "Queued",
    processing: "Processing…",
    tableTitle: "Title",
    tableDate: "Date",
    tableSize: "Size",
    tableActions: "Actions",
    showInFinder: "Show in Finder",
    cancel: "Cancel",
    delete: "Delete",
  },
  notifications: {
    doneTitle: "Download complete",
    errorTitle: "Download error",
  },
  format: {
    locale: "en-US",
    kb: "KB",
    mb: "MB",
  },
  inputErrors: {
    invalid_url: "Invalid URL",
    empty_path: "Path cannot be empty",
  },
  invalidInputFallback: "Invalid input",
  domain: {
    probeExit: (code: number | null, tail: string) =>
      `yt-dlp -J exited with code ${code}${tail ? ` — ${tail}` : ""}`,
    parseMetadata: (msg: string) => `Failed to parse metadata: ${msg}`,
    titleFailed: (code: number | null, tail: string) =>
      `yt-dlp: failed to fetch title (code ${code})${tail ? ` — ${tail}` : ""}`,
    ytdlpExit: (code: number | null, tail: string) =>
      `yt-dlp exited with code ${code}${tail ? ` — ${tail}` : ""}`,
    fileMissing: "File not found after download",
    fileMissingDetail: "File not found — it may have been deleted or moved",
  },
};
