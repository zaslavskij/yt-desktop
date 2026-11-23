## Проект: yt-desktop (Electron 44 + React 19 + yt-dlp)

Десктопный macOS-загрузчик видео. Пакуется в `.app` с четырьмя sidecar-бинарями (yt-dlp, ffmpeg, ffprobe, deno).
Порт одностраничного Electron-приложения на базе веб-версии `yt-downloader`.

### Команды

- `npm run dev` — dev-режим (HMR, electron-vite); бинари ищутся в `resources/bin/` и PATH
- `npm run build` — сборка main/preload/renderer (в `out/`)
- `npm run build:mac` — сборка + упаковка в `.app`/`.dmg` (в `dist/`); требует `resources/icon.icns` и `build/entitlements.mac.plist`
- `npm test` / `npm run lint` / `npm run format:check` — тесты vitest, eslint, prettier
- `npm run fetch-bins` — скачать все sidecar-бинари в `resources/bin/` (yt-dlp, ffmpeg, ffprobe, deno)
- `node scripts/fetch-bins.mjs --only <name>` — скачать один бинарь (`yt-dlp` / `ffmpeg` / `ffprobe` / `deno`)
- `python3 scripts/gen-icon.py` — перегенерировать placeholder-иконку `resources/icon.icns`

### Архитектура

```
src/
├── shared/types.ts          — типы Job, ErrorCode, IPC-контракт, Zod-схемы
├── main/                    — main-процесс Electron
│   ├── index.ts             — BrowserWindow, lifecycle
│   ├── ipc.ts               — ipcMain.handle (zod-валидация)
│   ├── paths.ts             — резолв путей к 4 бинарям (sidecar → env → PATH)
│   ├── files.ts             — pickDownloadedFile, sanitizeFileName, removeJobFiles
│   └── downloader/
│       ├── worker.ts        — очередь (MAX_CONCURRENT=1), 2 фазы (title → download)
│       ├── formats.ts       — buildYtdlpArgs, summarizeFormats, format selection
│       ├── progress.ts      — parseProgressLine (% / speed)
│       └── errors.ts        — ErrorCode enum
├── preload/index.ts         — contextBridge → window.api (invoke + on)
└── renderer/src/            — React 19 + Tailwind 4
    ├── App.tsx              — корневой layout
    ├── main.tsx             — entry point
    ├── index.css            — @import "tailwindcss" (ДОЛЖЕН быть первой строкой!)
    ├── components/          — DownloadForm, JobsTable, JobRow, JobActions, JobProgressBar, EmptyState
    │   └── ui/              — Button, Input, Spinner, Toast (базовые компоненты)
    ├── stores/              — Zustand (jobs.ts, settings.ts)
    └── lib/ipc.ts           — типизированные обёртки window.api
```

### IPC-контракт

Каналы определены в `src/shared/types.ts` (`IpcChannels`, `IpcEvents`):

| Канал                           | Направление     | Описание                                 |
| ------------------------------- | --------------- | ---------------------------------------- |
| `jobs:create`                   | renderer → main | Создать задачу (url, audioOnly, quality) |
| `jobs:list`                     | renderer → main | Список всех задач                        |
| `jobs:cancel`                   | renderer → main | Отменить задачу (SIGTERM → SIGKILL)      |
| `jobs:delete`                   | renderer → main | Удалить задачу + файлы                   |
| `jobs:probe`                    | renderer → main | Метаданные URL без скачивания            |
| `files:pickDir`                 | renderer → main | Диалог выбора папки                      |
| `files:reveal`                  | renderer → main | Показать файл в Finder                   |
| `settings:get` / `settings:set` | renderer → main | Настройки (downloadsDir, quality)        |
| `jobs:progress`                 | main → renderer | Прогресс загрузки (progress, speed)      |
| `jobs:updated`                  | main → renderer | Обновление состояния задачи              |

### Sidecar-бинари

Приложение использует четыре внешних бинаря, упаковываемых в `.app/Contents/Resources/bin/`:

| Бинарь    | Назначение                            | Источник                   | Архитектура      |
| --------- | ------------------------------------- | -------------------------- | ---------------- |
| `yt-dlp`  | Скачивание видео                      | GitHub Releases            | universal        |
| `ffmpeg`  | Конвертация аудио/мерж потоков        | evermeet.cx                | x86_64 (Rosetta) |
| `ffprobe` | Метаданные медиафайлов                | martin-riedl.de (fallback) | arm64            |
| `deno`    | JS-рантайм для YouTube EJS-экстракции | GitHub Releases            | universal (lipo) |

### Ключевые особенности (грабли!)

#### `ffmpegDir()` может вернуть `null`

`ffmpegDir()` возвращает `null`, если бинари найдены только как bare name (через PATH)
или если рядом с ffmpeg нет `ffprobe` (`paths.ts`).
В этом случае `--ffmpeg-location` **не передаётся** — yt-dlp сам ищет в PATH.
**Никогда не передавайте `--ffmpeg-location .`** — это вызывает ошибку «ffprobe and ffmpeg not found».

```ts
// worker.ts — правильный паттерн:
const dir = ffmpegDir(); // string | null
const args = buildYtdlpArgs(req, dir, rt);
// ffmpegLocation ? ['--ffmpeg-location', ffmpegLocation] : []
```

#### `--js-runtimes` обязателен для YouTube

YouTube использует JavaScript-экстракцию (EJS). Без `--js-runtimes deno:<path>` yt-dlp
выдаст «No supported JavaScript runtime found». deno ищется в `resources/bin/` (sidecar),
затем в PATH (deno → node → bun).

```ts
// worker.ts — helper:
function jsRuntimeArgs(): string[] {
  const rt = jsRuntimeBin();
  if (!rt) return [];
  return ["--js-runtimes", `${rt.name}:${rt.bin}`];
}
```

#### evermeet.cx агрессивно rate-limit'ит

При скачивании ffprobe/ffmpeg evermeet.cx часто возвращает HTTP 429.
Скрипт `fetch-bins.mjs` автоматически пробует `ffmpeg.martin-riedl.de` как fallback.
Оба retry'а с экспоненциальной задержкой (15с, 30с, 45с).

**Примечание:** martin-riedl.de — статические сборки только для arm64.
Для универсальной сборки нужно скачать обе архитектуры и lipo (как для deno).

#### Контекстное меню: capture vs bubble

В `DownloadForm.tsx` контекстное меню (ПКМ → «Вставить»/«Очистить») закрывалось по клику через
`document.addEventListener('click', close, true)` (capture-фаза). Capture на `document` срабатывает
**до** `onClick` кнопки → меню удаляется из DOM → `onClick` не вызывается.

**Решение:** убрать `true` — слушатель работает в bubble-фазе, `onClick` кнопки срабатывает первым.

```ts
// ❌ Ломает пункты меню
document.addEventListener("click", close, true);

// ✅ Правильно
document.addEventListener("click", close);
```

#### Кнопки: hover не должен «просачиваться» на заблокированные

Tailwind не поддерживает `disabled:hover:` как комбинатор — hover-классы срабатывают и на
disabled-кнопке. В `ui/Button.tsx` классы строятся условно, а проп `blocked` делает кнопку
визуально заблокированной, но **кликабельной** (например, чтобы показать Toast с объяснением,
почему нельзя скачать):

```tsx
const isBlocked = loading || blocked || Boolean(props.disabled);
// isBlocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-blue-700'
```

Для нативных `disabled`-кнопок работает и вариант с `enabled:hover:`:

```
enabled:hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50
```

#### Качество видео: три уровня + оценка размера в ProbeResult

`ProbeResult.videoOptions` — три уровня качества (`max`/`medium`/`min`), резолвленные из лестницы
уникальных высот ролика: `max` — самое высокое разрешение, `medium` — медиана (`floor(n/2)`), `min` —
самое низкое; совпадающие уровни дедуплицируются. Каждая опция несёт `width`/`height` и `sizeBytes` —
оценку размера видео через `filesize → filesize_approx → tbr×duration×125` (плюс размер аудиодорожки
при мерже: видео всегда со звуком).
`audioSizes` — итоговый MP3 перекодируется из `bestaudio` с `--audio-quality 0|9`, поэтому оценка считается от качества
кодирования и длительности: `bitrate × 125 × duration` (LAME VBR V0 ≈ 245 kbps для `high`, V9 ≈ 65 kbps для `low`).
Без `duration` оценка не показывается (поля в `audioSizes` отсутствуют).
Уровень качества хранится в задаче как `videoQuality: 'max'|'medium'|'min'` + `videoHeight` (резолвленная
высота); легаси-значения `best`/`1080p`/`720p` нормализуются `videoQualitySchema` (`best→max`, `1080p→medium`,
`720p→min`). Селектор `videoFormatSelector(cap)` гарантирует звук: все ветки содержат `+bestaudio` или
`[acodec!=none]`, голого `best` нет.

#### `extraResources` ломает подпись → afterSign-хук

`electron-builder` подписывает `.app` **до** копирования `extraResources` (бинари в `Resources/bin/`).
Итоговая подпись не покрывает ресурсы → `spctl` «code has no resources but signature indicates they must be present».
Решение: хук `afterSign` в `scripts/after-sign.mjs` переподписывает `.app` (`codesign --force --deep --sign -`)
**после** штатной подписи electron-builder, но **до** упаковки DMG/ZIP — артефакты содержат корректную подпись.

#### Homebrew-бинари непригодны для sidecar

Бинари из Homebrew динамически ссылаются на `/opt/homebrew/Cellar/...`.
В запечатанном `.app` эти пути не существуют → краш.
Используйте только статические сборки (evermeet.cx, martin-riedl.de, GitHub Releases).

#### Tailwind CSS: порядок импортов

В `src/renderer/src/index.css` директива `@import "tailwindcss"` **должна быть первой строкой**.
Иначе Tailwind не генерирует стили. Также добавлено `@source "../src"` для purge.

#### Выделение текста запрещено (user-select)

В `index.css` глобально запрещено выделение текста (`body { user-select: none }`) — это
десктопное приложение, случайное выделение при кликах выглядит как баг. Исключение — только
`input, textarea` (`user-select: text`). Не возвращайте выделение в компонентах.

### Переменные окружения

| Переменная                | По умолчанию | Описание                                            |
| ------------------------- | ------------ | --------------------------------------------------- |
| `YTDLP_PATH`              | —            | Переопределить путь к yt-dlp                        |
| `FFMPEG_PATH`             | —            | Переопределить путь к ffmpeg                        |
| `FFPROBE_PATH`            | —            | Переопределить путь к ffprobe                       |
| `DENO_PATH`               | —            | Переопределить путь к deno                          |
| `JS_RUNTIME_PATH`         | —            | Переопределить JS-рантайм (имя берётся из basename) |
| `CANCEL_SIGKILL_DELAY_MS` | 5000         | Задержка SIGKILL после SIGTERM                      |

### Конвенции

- Комментарии и строки ошибок — **на русском**
- Выделение текста запрещено глобально (`user-select: none`), исключение — `input, textarea`
- Prettier — `.prettierrc` (плагин `prettier-plugin-tailwindcss` сортирует Tailwind-классы); ESLint — `eslint.config.mjs`
- Тесты — **vitest** (`tests/`), фейковый yt-dlp — `tests/fixtures/fake-yt-dlp.mjs`
- IPC-валидация через **zod** (см. `shared/types.ts`)
- Состояние renderer — **Zustand** (`stores/jobs.ts`, `stores/settings.ts`)
- `resources/bin/` — gitignored (бинари скачиваются отдельно `npm run fetch-bins`)
- `build/entitlements.mac.plist` — required для `build:mac` (hardened runtime)
- `resources/icon.icns` — required для `build:mac` (генерируется `python3 scripts/gen-icon.py`)

### Тесты

```bash
npm test            # vitest run — 36 тестов
npm run test:watch  # watch mode
```

Покрытие: парсер прогресса (`progress.test.ts`), логика форматов + `--js-runtimes` (`formats.test.ts`), файловые операции (`files.test.ts`).
Для тестов воркера используется фейковый yt-dlp (`tests/fixtures/fake-yt-dlp.mjs`).
