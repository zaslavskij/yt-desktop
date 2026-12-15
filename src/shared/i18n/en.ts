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
    caption: "Language",
    label: "Interface language",
  },
  cookies: {
    caption: "Cookies",
    label: "YouTube cookies",
    tooltipLabel: "About YouTube cookies",
    off: "Off",
    hint: "Cookies are read from your browser only for YouTube requests (yt-dlp) — the app never stores or shares them.",
    keychainHint: "macOS may ask for Keychain access — choose “Always Allow”.",
    fdaHint:
      'If the browser is installed — this is a macOS block (Full Disk Access). Note: the toggle may be enabled, but the entry is tied to a previous build — select the app in System Settings → Privacy & Security → Full Disk Access (yt-desktop; Electron or your launch terminal in dev mode), press "−", then "+" to re-add it, and restart the app. Alternatively use a cookies.txt file (works without Full Disk Access).',
    checkNoAccess: (browser: string) =>
      `No access to ${browser} data: macOS blocks cookie reading. The Full Disk Access toggle may be enabled, but the entry is tied to a previous build: select the app in System Settings → Privacy & Security → Full Disk Access, press "−", then "+" to re-add the .app, and restart the app. Alternatively use a cookies.txt file.`,
    openSettings: "Open Full Disk Access settings…",
    helpLink: "Having trouble with cookies? Open the guide",
    helpAction: "Full guide",
    checkNotFound: (browser: string) =>
      `${browser} not found — make sure it is installed and has a profile.`,
    fileCaption: "Cookies file",
    fileLabel: "Cookies.txt file (Netscape format)",
    filePick: "Choose file…",
    fileClear: "Remove file",
    fileHint:
      "An alternative to reading from the browser — e.g. for Yandex Browser (yt-dlp cannot read it) or when macOS blocks access: export cookies.txt with a browser extension.",
    chrome: "Chrome",
    safari: "Safari",
    firefox: "Firefox",
    edge: "Edge",
    brave: "Brave",
    opera: "Opera",
    vivaldi: "Vivaldi",
    chromium: "Chromium",
  },
  theme: {
    light: "Light",
    dark: "Dark",
    system: "System",
    caption: "Theme",
    label: "Interface theme",
  },
  labels: {
    error: {
      cancelled: "Cancelled",
      title_failed: "Failed to fetch title",
      download_failed: "Download failed",
      file_missing: "File not found",
      auth_required: "YouTube sign-in required",
      rate_limited: "YouTube rate limit",
      cookies_failed: "Failed to read cookies",
      challenge_failed: "YouTube JS challenge failed",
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
    invalidUrl: "Invalid URL",
    added: "Added to the download queue",
    previewAlt: (title: string) => `Video preview: ${title}`,
    typeLabel: "Download type",
    tabVideo: "Video",
    tabAudio: "Audio (MP3)",
    videoQualityLegend: "Video quality",
    audioQualityLegend: "Audio quality",
    noAudioTrack: "This video has no audio track — the file will have no sound",
    submit: "Download",
  },
  contextMenu: {
    label: "URL field menu",
    paste: "Paste",
    clear: "Clear",
  },
  playlist: {
    modeLabel: "What to download",
    modeVideo: "This video",
    modePlaylist: "Whole playlist",
    entriesLabel: "Playlist items",
    selectAll: "Select all",
    selectNone: "Clear selection",
    selectedOf: (selected: number, total: number) =>
      `${selected} of ${total} selected`,
    alreadyAdded: "Already added",
    sizeHint: "Size estimate will be known during download",
    largeWarning: (n: number) => `Large playlist: ${n} jobs will be created`,
    submitVideo: (n: number) => `Download ${n} videos`,
    submitAudio: (n: number) => `Download ${n} audio files`,
    added: (n: number) => `Jobs added: ${n}`,
    empty: "No available videos in this playlist",
    groupProgress: (done: number, total: number) => `${done} of ${total}`,
    groupCancelAll: "Cancel all",
    groupRetryFailed: "Retry failed",
    groupDelete: "Delete playlist",
    groupDeleteConfirm: "Really delete all?",
    groupToggle: "Collapse or expand playlist",
    indexBadge: (index: number) => `#${index} in playlist`,
  },
  input: {
    clear: "Clear",
  },
  button: {
    loading: "Loading…",
  },
  toast: {
    close: "Close",
  },
  errorBoundary: {
    message: "Something went wrong. Try reloading the app.",
    reload: "Reload",
  },
  job: {
    videoBadge: "Video",
    queued: "Queued",
    processing: "Processing…",
    tableCaption: "Download list",
    tableTitle: "Title",
    tableDate: "Date",
    tableSize: "Size",
    tableActions: "Actions",
    showInFinder: "Show in Finder",
    cancel: "Cancel",
    delete: "Delete",
    deleteConfirm: "Really delete?",
    retry: "Retry",
    copyError: "Copy error",
    copied: "Copied",
    progressAria: (title: string) => `Download: ${title}`,
  },
  downloadsDir: {
    label: "Downloads folder",
    change: "Change",
  },
  notifications: {
    doneTitle: "Download complete",
    errorTitle: "Download error",
    playlistDoneTitle: "Playlist downloaded",
    playlistPartialTitle: "Playlist partially downloaded",
    playlistBody: (title: string, done: number, total: number, error: number) =>
      `“${title}”: ${done} of ${total} downloaded${error > 0 ? `, errors: ${error}` : ""}`,
  },
  format: {
    locale: "en-US",
    kb: "KB",
    mb: "MB",
  },
  inputErrors: {
    invalid_url: "Invalid URL",
    empty_path: "Path cannot be empty",
    empty_title: "Title cannot be empty",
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
    authRequired: (tail: string) =>
      `YouTube asks to confirm you are not a bot. Enable browser cookies in the app settings (header) and try again${tail ? ` — ${tail}` : ""}`,
    rateLimited: (tail: string) =>
      `YouTube temporarily rate-limited requests (HTTP 429). Wait a bit or enable browser cookies in the app settings${tail ? ` — ${tail}` : ""}`,
    challengeFailed: (tail: string) =>
      `Failed to solve the YouTube JS challenge (EJS). Usually fixed by updating yt-dlp: run "npm run fetch-bins" in dev mode, or install the latest app release${tail ? ` — ${tail}` : ""}`,
    cookiesFailed: (browser: string, tail: string) =>
      `Failed to read cookies${browser ? ` from ${browser}` : ""}. Make sure the browser is installed and you are signed in to YouTube${tail ? ` — ${tail}` : ""}`,
  },
};
