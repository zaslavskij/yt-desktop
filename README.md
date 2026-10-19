# YT Desktop

Десктопный загрузчик видео на базе Electron + React + yt-dlp + ffmpeg.

## Быстрый старт

```bash
# 1. Установить зависимости
npm install

# 2. Скачать sidecar-бинари (yt-dlp + ffmpeg + ffprobe + deno)
npm run fetch-bins

# 3. Запустить в dev-режиме
npm run dev
```

## Скрипты

| Команда               | Описание                              |
| --------------------- | ------------------------------------- |
| `npm run dev`         | Запуск в dev-режиме (HMR)             |
| `npm run build`       | Сборка main/preload/renderer          |
| `npm run build:mac`   | Сборка + упаковка в .app/.dmg         |
| `npm test`            | Тесты (vitest)                        |
| `npm run lint`        | ESLint                                |
| `npm run format`      | Prettier — автормат                   |
| `npm run fetch-bins`  | Скачать все sidecar-бинари            |

## Sidecar-бинари

Приложение использует четыре внешних бинаря (упаковываются в `.app`):

| Бинарь    | Назначение                              | Источник             | Размер     |
| --------- | --------------------------------------- | -------------------- | ---------- |
| `yt-dlp`  | Скачивание видео (standalone, Python)   | GitHub Releases      | ~36 МБ    |
| `ffmpeg`  | Конвертация аудио/мерж потоков          | evermeet.cx (LGPL)   | ~75 МБ    |
| `ffprobe` | Метаданные медиафайлов                  | evermeet.cx          | ~75 МБ    |
| `deno`    | JS-рантайм для YouTube-экстракции (EJS) | GitHub Releases      | ~160 МБ   |

Бинари кладутся в `resources/bin/` и упаковываются в `.app` при сборке через `extraResources`.

### Загрузка отдельных бинарей

```bash
node scripts/fetch-bins.mjs                  # все
node scripts/fetch-bins.mjs --only deno       # только deno
node scripts/fetch-bins.mjs --only ffmpeg     # только ffmpeg
```

### Переопределение путей

В dev-режиме можно указать свои пути через переменные окружения:
```bash
YTDLP_PATH=/usr/local/bin/yt-dlp FFMPEG_PATH=/usr/local/bin/ffmpeg npm run dev
DENO_PATH=/opt/homebrew/bin/deno npm run dev
```

## Сборка macOS .app

```bash
npm run build:mac
# Результат: dist/YT Desktop-0.1.0.dmg и dist/YT Desktop-0.1.0-mac.zip
```

### Подпись и нотаризация

Для распространения вне своего Mac нужен Apple Developer ID:
1. `hardenedRuntime: true` и entitlements уже настроены в `electron-builder.yml`
2. Добавить `CSC_NAME="Developer ID Application: ..." npm run build:mac`
3. Для нотаризации: `@electron/notarize` + Apple ID с app-specific password

## Архитектура

```
src/
├── shared/types.ts       — общие типы (Job, ErrorCode, IPC-контракт)
├── main/                 — main-процесс Electron
│   ├── index.ts          — окно, lifecycle
│   ├── ipc.ts            — ipcMain.handle + zod
│   ├── paths.ts          — резолв путей к бинарям
│   ├── files.ts          — файловые операции
│   └── downloader/       — воркер загрузок (2 фазы, отмена SIGTERM→SIGKILL)
├── preload/index.ts      — contextBridge → window.api
└── renderer/src/         — React UI
    ├── App.tsx
    ├── components/       — DownloadForm, JobsTable, JobRow, etc.
    └── stores/           — Zustand (jobs, settings)
```

## Тесты

```bash
npm test
```

Тесты покрывают парсер прогресса, логику форматов, файловые операции.  
Для тестов воркера используется фейковый yt-dlp (`tests/fixtures/fake-yt-dlp.mjs`).