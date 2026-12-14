# YT Desktop

[![CI](https://github.com/zaslavskij/yt-desktop/actions/workflows/ci.yml/badge.svg)](https://github.com/zaslavskij/yt-desktop/actions/workflows/ci.yml)
[![Latest Release](https://img.shields.io/github/v/release/zaslavskij/yt-desktop)](https://github.com/zaslavskij/yt-desktop/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[English](README.md) | **Русский**

Десктопный macOS-загрузчик видео на базе Electron + React + yt-dlp + ffmpeg.
Порт одностраничного Electron-приложения на базе веб-версии `yt-downloader` в нативное `.app`-приложение.

<!-- Скриншот: положите снимок окна в docs/screenshot-main.png и раскомментируйте блок:
<p align="center">
  <img src="docs/screenshot-main.png" alt="Главное окно YT Desktop" width="760">
</p>
-->

## Возможности

- **Видео и аудио** — скачивание на базе [yt-dlp](https://github.com/yt-dlp/yt-dlp): YouTube и другие поддерживаемые им сайты.
- **Три уровня качества** — `max` / `medium` / `min` с оценкой размера файла до скачивания; аудио — MP3 (высокое или низкое качество) тоже с оценкой размера.
- **Превью и метаданные** — обложка, название, длительность и доступные форматы появляются сразу после вставки ссылки (автопроба).
- **Очередь загрузок** — задачи обрабатываются по одной, с прогрессом и скоростью в реальном времени; незавершённые загрузки автоматически продолжаются после перезапуска.
- **История задач** — хранится локально и переживает перезапуски; ошибки показываются с понятными подсказками.
- **Drag & drop** — просто перетащите ссылку в окно приложения; у поля есть контекстное меню «Вставить» / «Очистить».
- **Нативные уведомления macOS** — о завершении и ошибках; клик по уведомлению показывает файл в Finder.
- **Темы оформления** — светлая, тёмная и системная, с плавным переключением.
- **Русский и английский** интерфейс.
- **Cookies YouTube** (опционально) — обход «Sign in to confirm you're not a bot» и HTTP 429 через cookies вашего браузера (см. «Приватность и cookies»).
- **Удобства** — своя папка загрузок, двухшаговое удаление, повтор при ошибке, ARIA-доступность и контраст AA.

## Содержание

- [Установка](#установка)
- [Разработка](#разработка)
- [Sidecar-бинари](#sidecar-бинари)
- [Сборка macOS .app](#сборка-macos-app)
- [Архитектура](#архитектура)
- [Тесты](#тесты)
- [Релизы](#релизы-semver-github-actions)
- [Приватность и cookies](#приватность-и-cookies)
- [Отказ от ответственности](#отказ-от-ответственности)
- [Лицензия](#лицензия)

## Установка

### Где скачать и что отправить другу

Готовые сборки — на [странице релизов](https://github.com/zaslavskij/yt-desktop/releases):

- **DMG** — `YT Desktop-<версия>-arm64.dmg` (например, `YT Desktop-0.8.1-arm64.dmg`, ~288 МБ — размер ориентировочный).
  Это один файл, внутри `.app` со всеми четырьмя sidecar-бинарями.
- **ZIP** — `YT Desktop-<версия>-arm64-mac.zip` — тоже подходит.

### Требования к Mac получателя

| Требование                      | Почему                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Apple Silicon** (M1/M2/M3/M4) | Сборка только arm64; на Intel не запустится                                                         |
| **Rosetta 2**                   | ffmpeg собран под x86_64 (запускается через Rosetta). Установка: `softwareupdate --install-rosetta` |

### Обход Gatekeeper

Приложение подписано adhoc (без Developer ID) → macOS покажет «неизвестный разработчик».
Переподпись выполняется автоматически хуком `afterSign` (`scripts/after-sign.mjs`) **внутри** electron-builder —
до упаковки DMG/ZIP, поэтому артефакты содержат корректно подписанный `.app`.

⚠ **После каждой пересборки перевыдайте Full Disk Access:** ad-hoc переподпись меняет cdhash, и прежнее разрешение перестаёт действовать (тумблер в настройках выглядит включённым, а macOS молча блокирует чтение cookies браузера). System Settings → Privacy & Security → Full Disk Access → выделите YT Desktop → «−», затем «+» и добавьте `.app` заново. Хук после сборки напоминает об этом в консоли.

**Пользователю:** перетащить `.app` из DMG в `/Applications`, затем:

- **macOS 14 и ранее:** right-click → «Открыть» → «Открыть». Без терминала.
- **macOS 15 (Sequoia):** при первом запуске дважды кликнуть → появится «неизвестный разработчик» →
  Параметры системы → Конфиденциальность и безопасность → «Открыть всё равно».

Если всё же «повреждено» (старая сборка или сбой передачи):

```bash
xattr -cr /Applications/YT\ Desktop.app
```

Для распространения без обхода Gatekeeper нужен Apple Developer ID — см. «Подпись и нотаризация».

## Разработка

### Требования

- **Node.js ≥ 22.12** (требование `electron`; `electron-vite` также допускает 20.19+) и npm.
- macOS — для сборки `.app`; результирующая сборка arm64 (Apple Silicon).

### Быстрый старт

```bash
# 1. Установить зависимости
npm install

# 2. Скачать sidecar-бинари (yt-dlp + ffmpeg + ffprobe + deno)
npm run fetch-bins

# 3. Запустить в dev-режиме
npm run dev
```

### Скрипты

| Команда                | Описание                       |
| ---------------------- | ------------------------------ |
| `npm run dev`          | Запуск в dev-режиме (HMR)      |
| `npm run build`        | Сборка main/preload/renderer   |
| `npm run build:mac`    | Сборка + упаковка в .app/.dmg  |
| `npm run typecheck`    | Проверка типов (tsc)           |
| `npm test`             | Тесты (vitest)                 |
| `npm run test:watch`   | Тесты в watch-режиме           |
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

**Итого:** ~347 МБ (ориентировочно). Бинари кладутся в `resources/bin/` и упаковываются в `.app` при сборке через `extraResources`.

### Загрузка отдельных бинарей

```bash
node scripts/fetch-bins.mjs                  # все
node scripts/fetch-bins.mjs --only deno       # только deno
node scripts/fetch-bins.mjs --only ffmpeg     # только ffmpeg
```

### Обновление бинарей (EJS и n-челлендж YouTube)

YouTube регулярно меняет JS-челленджи (`n challenge`), и устаревший yt-dlp перестаёт скачивать: `WARNING: n challenge solving failed`, затем `ERROR: The page needs to be reloaded`. Решатель челленджей (EJS, пакет `yt-dlp-ejs`) обновляется вместе с yt-dlp, поэтому:

- раз в несколько недель обновляйте бинари (`node scripts/fetch-bins.mjs --only yt-dlp`, при необходимости `--only deno`);
- приложение само передаёт yt-dlp флаг `--remote-components ejs:github` — свежие solver-скрипты подтягиваются автоматически;
- при сборке релиза в CI кэш бинарей ротируется еженедельно, чтобы `.app` не упаковывал старый yt-dlp.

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

### Переменные окружения

| Переменная                | По умолчанию | Описание                                            |
| ------------------------- | ------------ | --------------------------------------------------- |
| `YTDLP_PATH`              | —            | Переопределить путь к yt-dlp                        |
| `FFMPEG_PATH`             | —            | Переопределить путь к ffmpeg                        |
| `FFPROBE_PATH`            | —            | Переопределить путь к ffprobe                       |
| `DENO_PATH`               | —            | Переопределить путь к deno                          |
| `JS_RUNTIME_PATH`         | —            | Переопределить JS-рантайм (имя берётся из basename) |
| `CANCEL_SIGKILL_DELAY_MS` | `5000`       | Задержка SIGKILL после SIGTERM при отмене задачи    |

## Сборка macOS .app

```bash
npm run build:mac
# Результат: dist/YT Desktop-<версия>-arm64.dmg и dist/YT Desktop-<версия>-arm64-mac.zip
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
│       ├── ytdlpErrors.ts   — классификатор ошибок YouTube/cookies (auth_required, rate_limited…)
│       ├── formats.ts       — buildYtdlpArgs, cookiesArgs, jsRuntimeArgs, summarizeFormats, превью
│       └── progress.ts      — parseProgressLine (% / speed)
├── preload/index.ts         — contextBridge → window.api (типы из IpcChannels)
└── renderer/src/            — React 19 + Tailwind 4
    ├── App.tsx              — корневой layout
    ├── index.css            — Tailwind + семантические токены темы (surface/ink/accent…)
    ├── components/          — DownloadForm, JobsTable, JobRow, JobActions, JobProgressBar,
    │   │                      ContextMenu, QualityOptionList, EmptyState, CookiesSelect,
    │   │                      DownloadsDirSelect, ThemeToggle, LanguageSelect, AppFooter
    │   └── ui/              — Button, Input, Spinner, Toast, ErrorBoundary
    ├── hooks/               — useProbe, useToast, useMessages (каталог i18n)
    ├── stores/              — Zustand (jobs.ts, settings.ts)
    └── lib/                 — ipc.ts (window.api), errors.ts (разбор ошибок IPC), format.ts,
                               theme.ts, reconcileProbe.ts, clipboard.ts
```

## Тесты

```bash
npm test            # vitest run — 190 тестов
npm run test:watch  # watch mode
```

Покрытие по слоям:

- **Парсер прогресса и логика форматов** — `progress.test.ts`, `formats.test.ts` (включая `--js-runtimes`, `cookiesArgs`, оценки размеров видео/аудио).
- **Файловые операции** — `files.test.ts` (`sanitizeFileName`, переименование, удаление).
- **Воркер** — `worker.test.ts`: очередь, фазы, отмена, удаление, персист истории и авто-продолжение после перезапуска — на фейковом yt-dlp (`tests/fixtures/fake-yt-dlp.mjs`, режимы через `FAKE_YTDLP_MODE`).
- **Настройки и адаптер yt-dlp** — `settings.test.ts` (мок electron), `ytDlp.test.ts` (`tailLines`).
- **Ошибки IPC и согласование формы** — `errors.test.ts`, `reconcileProbe.test.ts`.
- **Тема оформления** — `theme.test.ts` (порядок слайдера), `themeToggle.test.tsx` (компонент).
- **Оповещения** — `notifications.test.ts` (`notificationFor` + подписка на jobEvents).
- **Персист истории задач** — `jobStorage.test.ts`, `jobStore.test.ts` (дебаунс записи, восстановление).
- **Интернационализация и футер** — `i18n.test.ts` (детект языка, паритет каталогов ru/en), `appFooter.test.tsx`.
- **Ошибки YouTube и cookies** — `ytdlpErrors.test.ts` (классификатор bot-check/429/сбоя cookies), `cookiesSelect.test.tsx`.
- **Компонентные smoke и UX/доступность** — `downloadForm.test.tsx` (jsdom + Testing Library), `jobActions.test.tsx` (двухшаговое удаление, retry), `jobProgressBar.test.tsx` (ARIA), `toast.test.tsx`, `downloadsDirSelect.test.tsx`, `jobRow.test.tsx` (копирование текста ошибки).

## Релизы (semver, GitHub Actions)

Релизный процесс автоматизирован через [release-please](https://github.com/googleapis/release-please):

1. Изменения идут через PR с заголовком по [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:` …) — по нему считается версия (semver).
2. После мержа в `main` бот ведёт PR «Release vX.Y.Z» с bump'ом версии и `CHANGELOG.md` (release notes собираются из коммитов автоматически).
3. Merge release-PR'а создаёт тег `vX.Y.Z` и GitHub Release; workflow `Release` собирает macOS dmg/zip и прикладывает их к релизу.

Прямой push в `main` запрещён (branch rules + локальный pre-push hook). CI на каждом PR: типы, линт, формат, тесты. Подробности — [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

Для ручной достройки артефактов (например, если автоматический прогон упал) workflow `Release` запускается и вручную (`workflow_dispatch`) с инпутом `tag` — он собирает `.app` из исходников этого тега и прикладывает dmg/zip к существующему релизу.

Список релизов: https://github.com/zaslavskij/yt-desktop/releases

## Приватность и cookies

Приложение не собирает, не хранит и не передаёт разработчику никаких персональных данных: нет телеметрии, аналитики, аккаунтов и внешних сервисов. Подробности — в [политике конфиденциальности](PRIVACY.md).

Опциональная настройка «Cookies YouTube» (дропдаун в шапке приложения) читает cookies выбранного браузера, чтобы yt-dlp мог аутентифицировать запросы к YouTube (обход «Sign in to confirm you're not a bot» и HTTP 429):

- Cookies читаются из вашего браузера (или из указанного вами файла `cookies.txt`) и используются **только** для запросов к YouTube через yt-dlp; приложение не сохраняет их и не передаёт третьим лицам. В настройках (`settings.json`) хранится только имя выбранного браузера или путь к файлу `cookies.txt`.
- Настройка выключена по умолчанию и включается только вами; описание назначения cookies и Keychain-промпт — в тултипе иконки ⓘ рядом с настройкой.
- Для Chromium-браузеров macOS показывает системный запрос Keychain (расшифровка cookies) — выбирайте «Разрешить всегда».
- **Full Disk Access обязателен** для чтения cookies Chrome и Safari: macOS не позволяет приложениям читать данные браузера без «Полного доступа к диску» (System Settings → Privacy & Security → Full Disk Access → yt-desktop). Без него yt-dlp отвечает «could not find … cookies database» — приложение показывает подсказку с этим решением, заранее проверяет доступ при выборе браузера и даёт кнопку быстрого перехода к настройкам. **Важно:** разрешение привязано к подписи бинаря — после пересборки `.app` добавьте её в Full Disk Access заново (запись можно удалить и добавить через «+») и перезапустите приложение.
- Если браузер не поддерживается yt-dlp (например, Яндекс.Браузер) или доступ всё равно блокируется — вместо браузера выберите **файл `cookies.txt`** (формат Netscape, экспорт расширением браузера): он передаётся yt-dlp напрямую и не зависит от TCC-доступа.

### Если cookies не работают

| Что вы видите                                                                                       | Что делать                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Sign in to confirm you're not a bot» или HTTP 429                                                  | Включите **Cookies** (дропдаун в шапке) → выберите браузер, в котором вы вошли в YouTube, и повторите                                                                                                                                                                                         |
| «Не удалось прочитать cookies» / «could not find … cookies database» / тост «Нет доступа к данным…» | Выдайте **Full Disk Access**: System Settings → Privacy & Security → Full Disk Access → выделите YT Desktop → «−», затем «+» и добавьте `.app` заново → перезапустите приложение. Кнопка «Открыть настройки Full Disk Access…» есть прямо в ошибке. После каждой пересборки `.app` повторяйте |
| macOS спрашивает доступ к Keychain                                                                  | Нажмите «Разрешить всегда» — это расшифровка cookies Chromium-браузеров                                                                                                                                                                                                                       |
| Вашего браузера нет в списке (например, Яндекс.Браузер)                                             | Экспортируйте `cookies.txt` расширением браузера и выберите его в блоке **Файл cookies** — работает без Full Disk Access и Keychain                                                                                                                                                           |
| «Не удалось решить JS-челлендж YouTube»                                                             | Устарел yt-dlp: обновите приложение (в dev-режиме — `npm run fetch-bins`) и повторите                                                                                                                                                                                                         |
| Ничего не помогло                                                                                   | Используйте файл `cookies.txt` (см. выше) — самый надёжный обход; и проверьте, что вы вошли в YouTube в выбранном браузере                                                                                                                                                                    |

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
