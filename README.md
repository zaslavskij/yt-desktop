# YT Desktop

[![CI](https://github.com/zaslavskij/yt-desktop/actions/workflows/ci.yml/badge.svg)](https://github.com/zaslavskij/yt-desktop/actions/workflows/ci.yml)
[![Latest Release](https://img.shields.io/github/v/release/zaslavskij/yt-desktop)](https://github.com/zaslavskij/yt-desktop/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**English** | [Русский](README.ru.md)

A native macOS video downloader built on Electron + React + yt-dlp + ffmpeg.
A port of the single-page `yt-downloader` web app to a native `.app` bundle.

<!-- Screenshot: put a window capture into docs/screenshot-main.png and uncomment the block:
<p align="center">
  <img src="docs/screenshot-main.png" alt="YT Desktop main window" width="760">
</p>
-->

## Features

- **Video and audio** — downloading powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp): YouTube and every other site it supports.
- **Three quality levels** — `max` / `medium` / `min` with an estimated file size before downloading; audio is MP3 (high or low quality) with a size estimate too.
- **Preview and metadata** — thumbnail, title, duration and available formats appear right after you paste a link (auto-probe).
- **Download queue** — jobs are processed one by one with live progress and speed; unfinished downloads resume automatically after a restart.
- **Job history** — stored locally and kept across restarts; errors come with clear hints.
- **Drag & drop** — just drop a link into the app window; the input field has a "Paste" / "Clear" context menu.
- **Native macOS notifications** — on completion and errors; clicking a notification reveals the file in Finder.
- **Themes** — light, dark and system, with smooth switching.
- **Russian and English** interface.
- **YouTube cookies** (optional) — bypass "Sign in to confirm you're not a bot" and HTTP 429 using your browser's cookies (see "Privacy and cookies").
- **Convenience** — custom downloads folder, two-step deletion, retry on error, ARIA accessibility and AA contrast.

## Contents

- [Installation](#installation)
- [Development](#development)
- [Sidecar binaries](#sidecar-binaries)
- [Building the macOS .app](#building-the-macos-app)
- [Architecture](#architecture)
- [Tests](#tests)
- [Releases](#releases-semver-github-actions)
- [Privacy and cookies](#privacy-and-cookies)
- [Disclaimer](#disclaimer)
- [License](#license)

## Installation

### Where to get it and what to send to a friend

Ready-to-use builds are on the [releases page](https://github.com/zaslavskij/yt-desktop/releases):

- **DMG** — `YT Desktop-<version>-arm64.dmg` (e.g. `YT Desktop-0.8.1-arm64.dmg`, ~288 MB — size is approximate).
  It is a single file containing the `.app` with all four sidecar binaries.
- **ZIP** — `YT Desktop-<version>-arm64-mac.zip` — works too.

### Requirements for the recipient's Mac

| Requirement               | Why                                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| **Apple Silicon** (M1–M4) | The build is arm64-only; it will not run on Intel                                              |
| **Rosetta 2**             | ffmpeg is built for x86_64 (runs via Rosetta). Install with `softwareupdate --install-rosetta` |

### Bypassing Gatekeeper

The app is signed adhoc (without a Developer ID) → macOS will show "unknown developer".
Re-signing is done automatically by the `afterSign` hook (`scripts/after-sign.mjs`) **inside** electron-builder —
before packaging DMG/ZIP, so the artifacts contain a correctly signed `.app`.

⚠ **Re-grant Full Disk Access after every rebuild:** the ad-hoc re-sign changes the cdhash, so the previous permission stops working (the toggle in System Settings looks enabled while macOS silently blocks browser cookie access). System Settings → Privacy & Security → Full Disk Access → select YT Desktop → "−", then "+" to re-add the `.app`. The hook prints this reminder after each build.

**For the user:** drag the `.app` from the DMG into `/Applications`, then:

- **macOS 14 and earlier:** right-click → "Open" → "Open". No terminal needed.
- **macOS 15 (Sequoia):** double-click at first launch → "unknown developer" appears →
  System Settings → Privacy & Security → "Open Anyway".

If the app still shows as "damaged" (an old build or a transfer failure):

```bash
xattr -cr /Applications/YT\ Desktop.app
```

To distribute without the Gatekeeper workaround you need an Apple Developer ID — see "Signing and notarization".

## Development

### Requirements

- **Node.js ≥ 22.12** (required by `electron`; `electron-vite` also allows 20.19+) and npm.
- macOS — for building the `.app`; the resulting build is arm64 (Apple Silicon).

### Quick start

```bash
# 1. Install dependencies
npm install

# 2. Fetch sidecar binaries (yt-dlp + ffmpeg + ffprobe + deno)
npm run fetch-bins

# 3. Run in dev mode
npm run dev
```

### Scripts

| Command                | Description                      |
| ---------------------- | -------------------------------- |
| `npm run dev`          | Run in dev mode (HMR)            |
| `npm run build`        | Build main/preload/renderer      |
| `npm run build:mac`    | Build + package into .app/.dmg   |
| `npm run typecheck`    | Type checking (tsc)              |
| `npm test`             | Tests (vitest)                   |
| `npm run test:watch`   | Tests in watch mode              |
| `npm run lint`         | ESLint                           |
| `npm run format`       | Prettier — format                |
| `npm run format:check` | Prettier — check without writing |
| `npm run fetch-bins`   | Download all sidecar binaries    |

## Sidecar binaries

The app uses four external binaries (bundled into the `.app`):

| Binary    | Purpose                                 | Source             | Architecture | Size    |
| --------- | --------------------------------------- | ------------------ | ------------ | ------- |
| `yt-dlp`  | Video downloading (standalone, Python)  | GitHub Releases    | universal    | ~35 MB  |
| `ffmpeg`  | Audio conversion / stream merging       | evermeet.cx (LGPL) | x86_64 ¹     | ~77 MB  |
| `ffprobe` | Media file metadata                     | martin-riedl.de ²  | arm64        | ~63 MB  |
| `deno`    | JS runtime for YouTube extraction (EJS) | GitHub Releases    | universal    | ~171 MB |

> ¹ ffmpeg x86_64 runs via Rosetta on Apple Silicon.
> ² evermeet.cx aggressively rate-limits (HTTP 429); the script automatically falls back to martin-riedl.de (arm64-only).

**Total:** ~347 MB (approximate). Binaries go into `resources/bin/` and are bundled into the `.app` at build time via `extraResources`.

### Downloading individual binaries

```bash
node scripts/fetch-bins.mjs                  # all
node scripts/fetch-bins.mjs --only deno       # deno only
node scripts/fetch-bins.mjs --only ffmpeg     # ffmpeg only
```

### Updating binaries (EJS and YouTube's n challenge)

YouTube regularly changes its JS challenges (`n challenge`), and an outdated yt-dlp stops downloading: `WARNING: n challenge solving failed`, then `ERROR: The page needs to be reloaded`. The challenge solver (EJS, the `yt-dlp-ejs` package) is updated along with yt-dlp, so:

- refresh the binaries every few weeks (`node scripts/fetch-bins.mjs --only yt-dlp`, add `--only deno` when needed);
- the app passes `--remote-components ejs:github` to yt-dlp — fresh solver scripts are fetched automatically;
- the release CI cache for binaries rotates weekly so the `.app` never bundles a stale yt-dlp.

### Overriding paths

In dev mode you can point to your own binaries via environment variables:

```bash
YTDLP_PATH=/usr/local/bin/yt-dlp FFMPEG_PATH=/usr/local/bin/ffmpeg npm run dev
FFPROBE_PATH=/usr/local/bin/ffprobe npm run dev
DENO_PATH=/opt/homebrew/bin/deno npm run dev
# Or the shared JS_RUNTIME_PATH (the name is taken from the basename):
JS_RUNTIME_PATH=/usr/local/bin/node npm run dev
```

> **Note:** Homebrew binaries are not suitable for `build:mac` (dynamic links into Cellar).
> For sidecar use static builds only.

### Environment variables

| Variable                  | Default | Description                                        |
| ------------------------- | ------- | -------------------------------------------------- |
| `YTDLP_PATH`              | —       | Override the path to yt-dlp                        |
| `FFMPEG_PATH`             | —       | Override the path to ffmpeg                        |
| `FFPROBE_PATH`            | —       | Override the path to ffprobe                       |
| `DENO_PATH`               | —       | Override the path to deno                          |
| `JS_RUNTIME_PATH`         | —       | Override the JS runtime (name taken from basename) |
| `CANCEL_SIGKILL_DELAY_MS` | `5000`  | SIGKILL delay after SIGTERM when cancelling a job  |

## Building the macOS .app

```bash
npm run build:mac
# Result: dist/YT Desktop-<version>-arm64.dmg and dist/YT Desktop-<version>-arm64-mac.zip
```

### Build requirements

| File                           | Purpose          | Status                                                     |
| ------------------------------ | ---------------- | ---------------------------------------------------------- |
| `resources/icon.icns`          | App icon         | ✓ placeholder (generated by `python3 scripts/gen-icon.py`) |
| `build/entitlements.mac.plist` | Hardened runtime | ✓ ready                                                    |
| `resources/bin/*`              | Sidecar binaries | ✓ fetched by `npm run fetch-bins`                          |

### Signing and notarization

To distribute outside your own Mac you need an Apple Developer ID:

1. `hardenedRuntime: true` and entitlements are already configured in `electron-builder.yml`
2. Add `CSC_NAME="Developer ID Application: ..." npm run build:mac`
3. For notarization: `@electron/notarize` + an Apple ID with an app-specific password

## Architecture

```
src/
├── shared/
│   ├── types.ts             — types Job, ErrorCode, Language, IPC contract, Zod schemas
│   └── i18n/                — message catalogs (ru/en), detectLanguage
├── main/                    — Electron main process
│   ├── index.ts             — BrowserWindow, lifecycle, initWorker
│   ├── ipc.ts               — typed ipcMain.handle (IpcChannels, zod)
│   ├── settings.ts          — settings persisted to userData/settings.json
│   ├── paths.ts             — resolving paths to the 4 binaries (sidecar → env → PATH)
│   ├── files.ts             — pickDownloadedFile, sanitizeFileName, renameDownloadedFile, removeJobFiles
│   ├── notifications.ts     — native macOS notifications (done/error, click → reveal/focus)
│   └── downloader/
│       ├── worker.ts        — worker facade + job history hydration
│       ├── jobStore.ts      — job repository (CRUD + events + persistence via JobStorage)
│       ├── jobStorage.ts    — file storage of job history (userData/jobs.json)
│       ├── queue.ts         — queue (MAX_CONCURRENT=1)
│       ├── jobRunner.ts     — 2 phases (title → download), SIGTERM→SIGKILL cancellation
│       ├── events.ts        — job event bus (updated/deleted, no Electron)
│       ├── ytDlp.ts         — yt-dlp spawn adapter (runYtDlp)
│       ├── ytdlpErrors.ts   — YouTube/cookies error classifier (auth_required, rate_limited…)
│       ├── formats.ts       — buildYtdlpArgs, cookiesArgs, jsRuntimeArgs, summarizeFormats, preview
│       └── progress.ts      — parseProgressLine (% / speed)
├── preload/index.ts         — contextBridge → window.api (types from IpcChannels)
└── renderer/src/            — React 19 + Tailwind 4
    ├── App.tsx              — root layout
    ├── index.css            — Tailwind + semantic theme tokens (surface/ink/accent…)
    ├── components/          — DownloadForm, JobsTable, JobRow, JobActions, JobProgressBar,
    │   │                      ContextMenu, QualityOptionList, EmptyState, CookiesSelect,
    │   │                      DownloadsDirSelect, ThemeToggle, LanguageSelect, AppFooter
    │   └── ui/              — Button, Input, Spinner, Toast, ErrorBoundary
    ├── hooks/               — useProbe, useToast, useMessages (i18n catalog)
    ├── stores/              — Zustand (jobs.ts, settings.ts)
    └── lib/                 — ipc.ts (window.api), errors.ts (IPC error parsing), format.ts,
                               theme.ts, reconcileProbe.ts, clipboard.ts
```

## Tests

```bash
npm test            # vitest run — 190 tests
npm run test:watch  # watch mode
```

Coverage by layer:

- **Progress parser and format logic** — `progress.test.ts`, `formats.test.ts` (including `--js-runtimes`, `cookiesArgs`, video/audio size estimates).
- **File operations** — `files.test.ts` (`sanitizeFileName`, renaming, removal).
- **Worker** — `worker.test.ts`: queue, phases, cancellation, deletion, history persistence and auto-resume after restart — against a fake yt-dlp (`tests/fixtures/fake-yt-dlp.mjs`, modes via `FAKE_YTDLP_MODE`).
- **Settings and yt-dlp adapter** — `settings.test.ts` (electron mocked), `ytDlp.test.ts` (`tailLines`).
- **IPC errors and form reconciliation** — `errors.test.ts`, `reconcileProbe.test.ts`.
- **Theme** — `theme.test.ts` (slider order), `themeToggle.test.tsx` (component).
- **Notifications** — `notifications.test.ts` (`notificationFor` + jobEvents subscription).
- **Job history persistence** — `jobStorage.test.ts`, `jobStore.test.ts` (debounced writes, restore).
- **Internationalization and footer** — `i18n.test.ts` (language detection, ru/en catalog parity), `appFooter.test.tsx`.
- **YouTube and cookies errors** — `ytdlpErrors.test.ts` (bot-check/429/cookies-failure classifier), `cookiesSelect.test.tsx`.
- **Component smoke and UX/accessibility** — `downloadForm.test.tsx` (jsdom + Testing Library), `jobActions.test.tsx` (two-step delete, retry), `jobProgressBar.test.tsx` (ARIA), `toast.test.tsx`, `downloadsDirSelect.test.tsx`, `jobRow.test.tsx` (copying the error text).

## Releases (semver, GitHub Actions)

The release process is automated with [release-please](https://github.com/googleapis/release-please):

1. Changes go through a PR titled per [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:` …) — the version (semver) is derived from it.
2. After merging into `main`, the bot maintains a "Release vX.Y.Z" PR with a version bump and `CHANGELOG.md` (release notes are collected from commits automatically).
3. Merging the release PR creates the `vX.Y.Z` tag and a GitHub Release; the `Release` workflow builds macOS dmg/zip and attaches them to the release.

Direct pushes to `main` are forbidden (branch rules + a local pre-push hook). CI runs on every PR: types, lint, format, tests. Details — [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md) (in Russian).

To rebuild artifacts manually (e.g. if the automatic run failed), the `Release` workflow can also be triggered by hand (`workflow_dispatch`) with a `tag` input — it builds the `.app` from that tag's sources and attaches dmg/zip to the existing release.

Release list: https://github.com/zaslavskij/yt-desktop/releases

## Privacy and cookies

The app collects, stores and sends no personal data to the developer: no telemetry, analytics, accounts or external services. Details — in the [privacy policy](PRIVACY.md).

The optional "YouTube cookies" setting (a dropdown in the app header) reads cookies of the browser you choose so that yt-dlp can authenticate YouTube requests (bypassing "Sign in to confirm you're not a bot" and HTTP 429):

- Cookies are read from your browser (or a `cookies.txt` file you specify) and used **only** for YouTube requests through yt-dlp; the app never stores them and never shares them with third parties. Only the name of the chosen browser or the path to the `cookies.txt` file is kept in the settings (`settings.json`).
- The setting is disabled by default and enabled only by you; the purpose of cookies and the Keychain prompt are described in the ⓘ icon tooltip next to the setting.
- For Chromium browsers macOS shows a system Keychain request (cookie decryption) — choose "Always Allow".
- **Full Disk Access is required** to read Chrome and Safari cookies: macOS does not let apps read browser data without it (System Settings → Privacy & Security → Full Disk Access → yt-desktop). Without it yt-dlp replies "could not find … cookies database" — the app shows a hint with this exact fix, pre-checks access when you pick a browser, and offers a quick shortcut to the settings. **Note:** the permission is tied to the binary's signature — after rebuilding the `.app`, add it to Full Disk Access again (the entry can be removed and re-added via "+") and restart the app.
- If the browser is not supported by yt-dlp (e.g. Yandex Browser) or access is still blocked — choose a **`cookies.txt` file** (Netscape format, exported with a browser extension) instead of the browser: it is passed to yt-dlp directly and does not depend on TCC access.

### If cookies don't work

| What you see                                                                                   | What to do                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Sign in to confirm you're not a bot" or HTTP 429                                              | Enable **Cookies** (the dropdown in the header) → pick the browser where you are signed in to YouTube, and try again                                                                                                                                                  |
| "Failed to read cookies" / "could not find … cookies database" / a "No access to … data" toast | Grant **Full Disk Access**: System Settings → Privacy & Security → Full Disk Access → select YT Desktop → "−", then "+" to re-add the `.app` → restart the app. The "Open Full Disk Access settings…" button is right in the error. Repeat after every `.app` rebuild |
| macOS asks for Keychain access                                                                 | Choose "Always Allow" — this is Chromium cookie decryption                                                                                                                                                                                                            |
| Your browser is not in the list (e.g. Yandex Browser)                                          | Export `cookies.txt` with a browser extension and pick it in the **Cookies file** block — works without Full Disk Access and Keychain                                                                                                                                 |
| "Failed to solve the YouTube JS challenge"                                                     | yt-dlp is outdated: update the app (in dev mode — `npm run fetch-bins`) and try again                                                                                                                                                                                 |
| Nothing helps                                                                                  | Use a `cookies.txt` file (see above) — the most reliable workaround; also check that you are signed in to YouTube in the selected browser                                                                                                                             |

## Disclaimer

YT Desktop is a general-purpose tool for downloading video and audio. Use it lawfully only: download your own content, public domain material, content under free licenses (Creative Commons etc.) or with explicit permission from the rightsholder.

- The software is provided "as is" (AS IS) — without warranties of merchantability, fitness for a particular purpose, error-free operation, or any guarantee that the software will be updated or maintained.
- The author (Paul Zaslavskij) and contributors are not liable for the use of the software, for content downloaded with it, or for consequences of infringing third-party rights.
- The author and contributors are not liable for any damage caused by using or being unable to use the software: corruption or loss of data and files, system failures, lost profits and any other direct or indirect consequences.
- The user is solely responsible for complying with copyright and related rights, the terms of use of websites and services (including YouTube), and the applicable law of their country.
- By enabling the "YouTube cookies" option, the user confirms awareness that their browser cookies are read to authenticate YouTube requests (see "Privacy and cookies").
- The project is not affiliated with YouTube, Google or any other services the content is downloaded from; trademarks belong to their owners.
- The disclaimer applies to the extent permitted by applicable law; statutory consumer rights are preserved.

## License

The project code is distributed under the [MIT License](LICENSE) (SPDX: `MIT`).

Sidecar binaries are not part of the project code, run as separate processes and are distributed under their own licenses:

| Binary             | License                         | Source                       |
| ------------------ | ------------------------------- | ---------------------------- |
| `yt-dlp`           | Unlicense (public domain)       | github.com/yt-dlp/yt-dlp     |
| `ffmpeg`/`ffprobe` | GPL / LGPL (see the build site) | evermeet.cx, martin-riedl.de |
| `deno`             | MIT                             | github.com/denoland/deno     |

Details and links to the source code of third-party components — in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
