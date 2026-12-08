# YT Desktop

Десктопный macOS-загрузчик видео на базе Electron + React + yt-dlp + ffmpeg.
Порт веб-версии [yt-downloader](../yt-downloader/) в нативное `.app`-приложение.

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

| Команда                | Описание                       |
| ---------------------- | ------------------------------ |
| `npm run dev`          | Запуск в dev-режиме (HMR)      |
| `npm run build`        | Сборка main/preload/renderer   |
| `npm run build:mac`    | Сборка + упаковка в .app/.dmg  |
| `npm run typecheck`    | Проверка типов (tsc)           |
| `npm test`             | Тесты (vitest)                 |
| `npm run lint`         | ESLint                         |
| `npm run format`       | Prettier — автоформат          |
| `npm run format:check` | Prettier — проверка без записи |
| `npm run fetch-bins`   | Скачать все sidecar-бинари     |

## Sidecar-бинари

Приложение использует четыре внешних бинаря (упаковываются в `.app`):

| Бинарь    | Назначение                              | Источник           | Архитектура | Размер  |
| --------- | --------------------------------------- | ------------------ | ----------- | ------- |
| `yt-dlp`  | Скачивание видео (standalone, Python)   | GitHub Releases    | universal   | ~35 МБ  |
| `ffmpeg`  | Конвертация аудио/мерж потоков          | evermeet.cx (LGPL) | x86_64 ¹    | ~77 МБ  |
| `ffprobe` | Метаданные медиафайлов                  | martin-riedl.de ²  | arm64       | ~63 МБ  |
| `deno`    | JS-рантайм для YouTube-экстракции (EJS) | GitHub Releases    | universal   | ~171 МБ |

> ¹ ffmpeg x86_64 работает через Rosetta на Apple Silicon.  
> ² evermeet.cx агрессивно rate-limit'ит (HTTP 429); скрипт автоматически переключается на martin-riedl.de fallback (arm64-only).

**Итого:** ~347 МБ. Бинари кладутся в `resources/bin/` и упаковываются в `.app` при сборке через `extraResources`.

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
FFPROBE_PATH=/usr/local/bin/ffprobe npm run dev
DENO_PATH=/opt/homebrew/bin/deno npm run dev
# Или через общий JS_RUNTIME_PATH (имя берётся из basename):
JS_RUNTIME_PATH=/usr/local/bin/node npm run dev
```

> **Примечание:** Homebrew-бинари непригодны для `build:mac` (динамические линки на Cellar).
> Для sidecar используйте только статические сборки.

## Сборка macOS .app

```bash
npm run build:mac
# Результат: dist/YT Desktop-0.1.0-arm64.dmg и dist/YT Desktop-0.1.0-arm64-mac.zip
```

### Требования для сборки

| Файл                           | Назначение             | Статус                                                     |
| ------------------------------ | ---------------------- | ---------------------------------------------------------- |
| `resources/icon.icns`          | Иконка приложения      | ✓ placeholder (генерируется `python3 scripts/gen-icon.py`) |
| `build/entitlements.mac.plist` | Права hardened Runtime | ✓ готово                                                   |
| `resources/bin/*`              | Sidecar-бинари         | ✓ скачиваются `npm run fetch-bins`                         |

### Подпись и нотаризация

Для распространения вне своего Mac нужен Apple Developer ID:

1. `hardenedRuntime: true` и entitlements уже настроены в `electron-builder.yml`
2. Добавить `CSC_NAME="Developer ID Application: ..." npm run build:mac`
3. Для нотаризации: `@electron/notarize` + Apple ID с app-specific password

## Распространение

### Что отправлять другу

**DMG** — `dist/YT Desktop-0.1.0-arm64.dmg` (~288 МБ). Это один файл, внутри `.app` со всеми четырьмя sidecar-бинарями. ZIP (`YT Desktop-0.1.0-arm64-mac.zip`, ~288 МБ) тоже подходит.

### Требования к Mac получателя

| Требование                      | Почему                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Apple Silicon** (M1/M2/M3/M4) | Сборка только arm64; на Intel не запустится                                                         |
| **Rosetta 2**                   | ffmpeg собран под x86_64 (запускается через Rosetta). Установка: `softwareupdate --install-rosetta` |

### Обход Gatekeeper

Приложение подписано adhoc (без Developer ID) → macOS покажет «неизвестный разработчик».
Переподпись выполняется автоматически хуком `afterSign` (`scripts/after-sign.mjs`) **внутри** electron-builder —
до упаковки DMG/ZIP, поэтому артефакты содержат корректно подписанный `.app`.

**Другу:** перетащить `.app` из DMG в `/Applications`, затем:

- **macOS 14 и ранее:** right-click → «Открыть» → «Открыть». Без терминала.
- **macOS 15 (Sequoia):** при первом запуске дважды кликнуть → появится «неизвестный разработчик» →
  Параметры системы → Конфиденциальность и безопасность → «Открыть всё равно».

Если всё же «повреждено» (старая сборка или сбой передачи):

```bash
xattr -cr /Applications/YT\ Desktop.app
```

### Путь к полноценной подписи

Для распространения без `xattr` нужен Apple Developer ID:

1. `hardenedRuntime: true` и entitlements уже настроены в `electron-builder.yml`
2. `CSC_NAME="Developer ID Application: ..." npm run build:mac`
3. Нотаризация: `@electron/notarize` + Apple ID с app-specific password

## Архитектура

```
src/
├── shared/
│   ├── types.ts             — типы Job, ErrorCode, Language, IPC-контракт, Zod-схемы
│   └── i18n/                — каталоги сообщений (ru/en), detectLanguage
├── main/                    — main-процесс Electron
│   ├── index.ts             — BrowserWindow, lifecycle, initWorker
│   ├── ipc.ts               — типизированные ipcMain.handle (IpcChannels, zod)
│   ├── settings.ts          — настройки с персистом в userData/settings.json
│   ├── paths.ts             — резолв путей к 4 бинарям (sidecar → env → PATH)
│   ├── files.ts             — pickDownloadedFile, sanitizeFileName, renameDownloadedFile, removeJobFiles
│   ├── notifications.ts     — нативные оповещения macOS (done/error, клик → reveal/focus)
│   └── downloader/
│       ├── worker.ts        — фасад воркера + гидратация истории задач
│       ├── jobStore.ts      — репозиторий задач (CRUD + события + персист через JobStorage)
│       ├── jobStorage.ts    — файловое хранилище истории задач (userData/jobs.json)
│       ├── queue.ts         — очередь (MAX_CONCURRENT=1)
│       ├── jobRunner.ts     — 2 фазы (title → download), отмена SIGTERM→SIGKILL
│       ├── events.ts        — шина событий задач (updated/deleted, без Electron)
│       ├── ytDlp.ts         — адаптер spawn yt-dlp (runYtDlp)
│       ├── formats.ts       — buildYtdlpArgs, summarizeFormats (превью/thumbnail)
│       └── progress.ts      — parseProgressLine (% / speed)
├── preload/index.ts         — contextBridge → window.api (типы из IpcChannels)
└── renderer/src/            — React 19 + Tailwind 4
    ├── App.tsx              — корневой layout
    ├── components/          — DownloadForm, JobsTable, JobRow, JobActions, etc.
    │   │                      ContextMenu, QualityOptionList
    │   └── ui/              — Button, Input, Spinner, Toast, ErrorBoundary
    ├── hooks/               — useProbe, useToast, useMessages (каталог i18n)
    ├── stores/              — Zustand (jobs.ts, settings.ts)
    └── lib/                 — ipc.ts (window.api), format.ts, theme.ts
```

## Тесты

```bash
npm test            # vitest run — 140 тестов
npm run test:watch  # watch mode
```

Покрытие: парсер прогресса (`progress.test.ts`), логика форматов + `--js-runtimes` (`formats.test.ts`), файловые операции (`files.test.ts`), воркер — очередь, фазы, отмена, удаление (`worker.test.ts`) на фейковом yt-dlp (`tests/fixtures/fake-yt-dlp.mjs`, режимы задаются `FAKE_YTDLP_MODE`). Компонентный smoke-тест формы загрузки (`downloadForm.test.tsx`, jsdom), оповещения о завершении/ошибке загрузки (`notifications.test.ts`). Персист истории задач — `jobStorage.test.ts` (файловое хранилище) и `jobStore.test.ts` (дебаунс записи, восстановление). Интернационализация — `i18n.test.ts` (детект языка, паритет каталогов ru/en), футер с версией — `appFooter.test.tsx`. UX и доступность — `jobActions.test.tsx` (двухшаговое удаление, retry), `jobProgressBar.test.tsx` (ARIA прогресса), `toast.test.tsx`, `downloadsDirSelect.test.tsx`.

## Релизы (semver, GitHub Actions)

Релизный процесс автоматизирован через [release-please](https://github.com/googleapis/release-please):

1. Изменения идут через PR с заголовком по [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:` …) — по нему считается версия (semver).
2. После мержа в `main` бот ведёт PR «Release vX.Y.Z» с bump'ом версии и `CHANGELOG.md` (release notes собираются из коммитов автоматически).
3. Merge release-PR'а создаёт тег `vX.Y.Z` и GitHub Release; workflow `Release` собирает macOS dmg/zip и прикладывает их к релизу.

Прямой push в `main` запрещён (branch rules + локальный pre-push hook). CI на каждом PR: типы, линт, формат, тесты. Подробности — [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

Список релизов: https://github.com/zaslavskij/yt-desktop/releases

## Приватность и cookies

Приложение не собирает, не хранит и не передаёт разработчику никаких персональных данных: нет телеметрии, аналитики, аккаунтов и внешних сервисов. Подробности — в [политике конфиденциальности](PRIVACY.md).

Опциональная настройка «Cookies YouTube» (дропдаун в шапке приложения) читает cookies выбранного браузера, чтобы yt-dlp мог аутентифицировать запросы к YouTube (обход «Sign in to confirm you're not a bot» и HTTP 429):

- Cookies читаются из вашего браузера и используются **только** для запросов к YouTube через yt-dlp; приложение не сохраняет их и не передаёт третьим лицам. В настройках (`settings.json`) хранится только имя выбранного браузера.
- Настройка выключена по умолчанию и включается только вами; описание назначения cookies и Keychain-промпт — в тултипе иконки ⓘ рядом с настройкой.
- Для Chromium-браузеров macOS показывает системный запрос Keychain (расшифровка cookies) — выбирайте «Разрешить всегда». Safari может потребовать Full Disk Access.

## Отказ от ответственности

YT Desktop — инструмент общего назначения для скачивания видео и аудио. Используйте программу только законным способом: загружайте собственный контент, материалы в общественном достоянии, под свободными лицензиями (Creative Commons и т. п.) или с явного разрешения правообладателя.

- Программа предоставляется «как есть» (AS IS) — без гарантий работоспособности, безошибочного функционирования, соответствия вашим целям и ожиданиям, а также без гарантий, что программа будет обновляться или поддерживаться.
- Автор (Paul Zaslavskij) и контрибьюторы не несут ответственности за использование программы, за контент, скачанный с её помощью, и за последствия нарушения прав третьих лиц.
- Автор и контрибьюторы не несут ответственности за любой ущерб, причинённый использованием или невозможностью использования программы: повреждение или потерю данных и файлов, сбои системы, упущенную выгоду и иные прямые или косвенные последствия.
- Пользователь самостоятельно несёт ответственность за соблюдение авторских и смежных прав, условий использования сайтов и сервисов (в том числе YouTube), а также применимого законодательства своей страны.
- Включая опцию «Cookies YouTube», пользователь подтверждает, что осознаёт чтение cookies его браузера для аутентификации запросов к YouTube (см. раздел «Приватность и cookies»).
- Проект не аффилирован с YouTube, Google или иными сервисами, с которых скачивается контент; товарные знаки принадлежат их правообладателям.
- Отказ действует в пределах, допускаемых применимым правом; установленные законом права потребителей сохраняются.

## Лицензия

Код проекта распространяется под [лицензией MIT](LICENSE) (SPDX: `MIT`).

Sidecar-бинари не входят в код проекта, запускаются как отдельные процессы и распространяются под своими лицензиями:

| Бинарь             | Лицензия                           | Источник                     |
| ------------------ | ---------------------------------- | ---------------------------- |
| `yt-dlp`           | Unlicense (общественное достояние) | github.com/yt-dlp/yt-dlp     |
| `ffmpeg`/`ffprobe` | GPL / LGPL (см. сайт сборки)       | evermeet.cx, martin-riedl.de |
| `deno`             | MIT                                | github.com/denoland/deno     |

Подробности и ссылки на исходные тексты сторонних компонентов — в [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
