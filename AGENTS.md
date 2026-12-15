## Проект: yt-desktop (Electron 44 + React 19 + yt-dlp)

Десктопный macOS-загрузчик видео. Пакуется в `.app` с четырьмя sidecar-бинарями (yt-dlp, ffmpeg, ffprobe, deno).
Порт одностраничного Electron-приложения на базе веб-версии `yt-downloader`.

### Команды

- `npm run dev` — dev-режим (HMR, electron-vite); бинари ищутся в `resources/bin/` и PATH
- `npm run build` — сборка main/preload/renderer (в `out/`)
- `npm run build:mac` — сборка + упаковка в `.app`/`.dmg` (в `dist/`); требует `resources/icon.icns` и `build/entitlements.mac.plist`
- `npm run typecheck` — проверка типов tsc (web + node конфиги); встроена в `build`/`build:mac`
- `npm test` / `npm run lint` / `npm run format:check` — тесты vitest, eslint, prettier
- `npm run fetch-bins` — скачать все sidecar-бинари в `resources/bin/` (yt-dlp, ffmpeg, ffprobe, deno)
- `node scripts/fetch-bins.mjs --only <name>` — скачать один бинарь (`yt-dlp` / `ffmpeg` / `ffprobe` / `deno`)
- `python3 scripts/gen-icon.py` — перегенерировать placeholder-иконку `resources/icon.icns`

### Архитектура

```
src/
├── shared/
│   ├── types.ts             — типы Job, ErrorCode, Language, IPC-контракт, Zod-схемы, IpcError
│   └── i18n/                — каталоги сообщений (ru.ts, en.ts), messages(), detectLanguage()
├── main/                    — main-процесс Electron
│   ├── index.ts             — BrowserWindow, lifecycle, initWorker
│   ├── ipc.ts               — типизированные ipcMain.handle (IpcChannels, zod)
│   ├── settings.ts          — настройки с персистом в userData/settings.json
│   ├── paths.ts             — резолв путей к 4 бинарям (sidecar → env → PATH)
│   ├── files.ts             — pickDownloadedFile, sanitizeFileName, renameDownloadedFile, removeJobFiles
│   ├── notifications.ts     — нативные оповещения macOS (done/error, клик → reveal/focus)
│   └── downloader/
│       ├── worker.ts        — фасад + фабрика createWorker, гидратация истории, probeUrl (yt-dlp -J)
│       ├── jobStore.ts      — репозиторий задач (CRUD + события + персист через JobStorage)
│       ├── jobStorage.ts    — файловое хранилище истории задач (userData/jobs.json)
│       ├── queue.ts         — очередь (MAX_CONCURRENT=1)
│       ├── jobRunner.ts     — 2 фазы (title → download), отмена, удаление файлов
│       ├── events.ts        — шина событий задач (updated/deleted, без Electron)
│       ├── ytDlp.ts         — адаптер spawn yt-dlp (runYtDlp)
│       ├── ytdlpErrors.ts   — классификатор ошибок YouTube/cookies + FDA-детект (isFdaBlocked)
│       ├── browserAccess.ts — preflight-проверка доступа к cookies-данным браузера (TCC)
│       ├── formats.ts       — buildYtdlpArgs, cookiesArgs, summarizeFormats, jsRuntimeArgs
│       └── progress.ts      — parseProgressLine (% / speed)
├── preload/index.ts         — contextBridge → window.api (invoke + on, типы из IpcChannels)
└── renderer/src/            — React 19 + Tailwind 4
    ├── App.tsx              — корневой layout
    ├── main.tsx             — entry point
    ├── index.css            — @import "tailwindcss" (ДОЛЖЕН быть первой строкой!)
    ├── components/          — DownloadForm, JobsTable, JobRow, JobActions, JobProgressBar, EmptyState
    │   │                      PlaylistPanel (состав плейлиста), PlaylistGroup (группа в таблице),
    │   │                      ContextMenu, QualityOptionList, ThemeToggle, LanguageSelect, CookiesSelect,
    │   │                      DownloadsDirSelect, AppFooter
    │   └── ui/              — Button, Input, Spinner, Toast, ErrorBoundary (базовые компоненты)
    ├── hooks/               — useProbe (проба метаданных), useToast, useMessages (каталог i18n)
    ├── stores/              — Zustand (jobs.ts, settings.ts)
    └── lib/                 — ipc.ts (window.api), format.ts (форматтеры), theme.ts (порядок слайдера темы),
                               errors.ts (разбор ошибок IPC), reconcileProbe.ts (форма ↔ форматы)
```

### IPC-контракт

Каналы определены в `src/shared/types.ts` (`IpcChannels`, `IpcEvents`):

| Канал                           | Направление     | Описание                                   |
| ------------------------------- | --------------- | ------------------------------------------ |
| `jobs:create`                   | renderer → main | Создать задачу (url, audioOnly, quality)   |
| `jobs:createMany`               | renderer → main | Создать задачи из плейлиста (N штук)       |
| `jobs:list`                     | renderer → main | Список всех задач                          |
| `jobs:cancel`                   | renderer → main | Отменить задачу (SIGTERM → SIGKILL)        |
| `jobs:delete`                   | renderer → main | Удалить задачу + файлы                     |
| `jobs:probe`                    | renderer → main | Метаданные URL: видео или плейлист         |
| `files:pickDir`                 | renderer → main | Диалог выбора папки                        |
| `files:pickFile`                | renderer → main | Диалог выбора файла cookies.txt            |
| `cookies:check`                 | renderer → main | Preflight-доступ к cookies браузера (TCC)  |
| `files:reveal`                  | renderer → main | Показать файл в Finder                     |
| `settings:get` / `settings:set` | renderer → main | Настройки (downloadsDir, quality, cookies) |
| `app:version`                   | renderer → main | Номер версии приложения                    |
| `app:openPrivacySettings`       | renderer → main | Открыть настройки Full Disk Access         |
| `app:openHelp`                  | renderer → main | Открыть инструкцию по cookies (README)     |
| `jobs:updated`                  | main → renderer | Обновление задачи (включая прогресс)       |
| `jobs:deleted`                  | main → renderer | Задача удалена (id)                        |

### Sidecar-бинари

Приложение использует четыре внешних бинаря, упаковываемых в `.app/Contents/Resources/bin/`:

| Бинарь    | Назначение                            | Источник                   | Архитектура      |
| --------- | ------------------------------------- | -------------------------- | ---------------- |
| `yt-dlp`  | Скачивание видео                      | GitHub Releases            | universal        |
| `ffmpeg`  | Конвертация аудио/мерж потоков        | evermeet.cx                | x86_64 (Rosetta) |
| `ffprobe` | Метаданные медиафайлов                | martin-riedl.de (fallback) | arm64            |
| `deno`    | JS-рантайм для YouTube EJS-экстракции | GitHub Releases            | universal (lipo) |

### Ключевые особенности (грабли!)

#### Настройки живут в main, папка загрузок — через DI

`settings.ts` (main) — единственный источник настроек с персистом в
`userData/settings.json`. Воркер **не** импортирует настройки напрямую:
папка загрузок инжектируется через `initWorker({ downloadsDir })` в `index.ts`
(иначе воркер тянул бы за собой Electron и стал бы не тестируемым).
Не хардкодьте `~/Downloads` в `worker.ts` — раньше из-за этого настройка
`downloadsDir` полностью игнорировалась.

#### История задач персистится в `jobs.json`

`JobStore` сохраняет задачи через порт `JobStorage` (файловая реализация —
`jobStorage.ts`, инжектируется через `initWorker({ storage })` как и `downloadsDir`).
Статусы пишутся немедленно, прогресс — с дебаунсом (шлётся на каждую строку вывода
yt-dlp); запись атомарная (tmp + rename), `flushJobs()` дописывает отложенное по
`before-quit`. При старте задачи восстанавливаются (`restore` + `prepareRestoredJob`):
`processing` → `pending` — авто-продолжение, yt-dlp дорезает `.part` сам (output-шаблон
стабилен на jobId); `done` с пропавшим файлом → `error`/`file_missing`. Легаси-качество
из старых файлов нормализуется `videoQualitySchema`; битый файл → пустая история,
испорченные записи выкидываются по одной. Renderer не меняется — `App.tsx` сам делает
`fetchJobs()` на старте.

#### Ошибки IPC: код сериализуется префиксом

Electron теряет кастомные поля `Error` при сериализации через `ipcMain.handle`.
Поэтому `IpcError` (`shared/types.ts`) уходит в renderer сообщением вида
`«code: message»`, а `safeHandle` (`ipc.ts`) оборачивает все ошибки:
`IpcError` → его код, `ZodError` → `invalid_input`, прочие → `unknown`.
В renderer сообщение разбирают `errorMessage()` / `errorCode()` (`lib/errors.ts`) —
они также срезают служебный префикс Electron («Error invoking remote method '…': …»).

#### Оповещения: переход в done/error, без Electron в доменном слое

`notifications.ts` (main) подписывается на шину `jobEvents` и показывает нативные уведомления
macOS (`Notification`) при переходе задачи в `done` / `error`. Триггер — именно **переход**
статуса (ведётся `Map` предыдущих статусов): шина шлёт `updated` на каждый прогресс, и проверка
«status === done» давала бы дубли. `cancelled` не оповещается (намеренное действие пользователя).
Клик по оповещению: `done` → показать файл в Finder (`shell.showItemInFolder`), `error` → фокус
окна приложения. Чистая логика (`notificationFor`) отделена от Electron и покрыта тестами.

#### `ffmpegDir()` может вернуть `null`

`ffmpegDir()` возвращает `null`, если бинари найдены только как bare name (через PATH)
или если рядом с ffmpeg нет `ffprobe` (`paths.ts`).
В этом случае `--ffmpeg-location` **не передаётся** — yt-dlp сам ищет в PATH.
**Никогда не передавайте `--ffmpeg-location .`** — это вызывает ошибку «ffprobe and ffmpeg not found».

```ts
// jobRunner.ts — правильный паттерн:
const dir = ffmpegDir(); // string | null
const args = buildYtdlpArgs(req, dir, rt);
// ffmpegLocation ? ['--ffmpeg-location', ffmpegLocation] : []
```

#### `--js-runtimes` обязателен для YouTube

YouTube использует JavaScript-экстракцию (EJS). Без `--js-runtimes deno:<path>` yt-dlp
выдаст «No supported JavaScript runtime found». deno ищется в `resources/bin/` (sidecar),
затем в PATH (deno → node → bun).

```ts
// formats.ts — единое место конструирования (используется везде, где нужен yt-dlp):
export function jsRuntimeArgs(
  rt: { name: string; bin: string } | null,
): string[] {
  return rt ? ["--js-runtimes", `${rt.name}:${rt.bin}`] : [];
}
```

#### Cookies YouTube: `--cookies-from-browser`, cookies.txt и бот-челлендж

YouTube всё чаще требует аутентификацию: «Sign in to confirm you're not a bot»
и HTTP 429 (rate limit). Лечится cookies залогиненного аккаунта — два источника
в `AppSettings`, блок `CookiesSelect` в шапке: `cookiesFromBrowser` (дропдаун
браузера) и `cookiesFile` (файл cookies.txt в формате Netscape). Источники
**взаимоисключаются** (store сбрасывает второй при выборе), у файла приоритет.
`cookiesArgs(browser, file)` (`formats.ts` — единое место конструирования, как
`jsRuntimeArgs`) даёт `--cookies <file>` либо `--cookies-from-browser <browser>`.
Значение уходит во **все** три запуска yt-dlp (проба, фаза заголовка, фаза
загрузки).

Ошибки yt-dlp классифицируются `classifyYtdlpError` (`downloader/ytdlpErrors.ts`)
по выводу stderr в коды `auth_required` / `rate_limited` / `cookies_failed` /
`challenge_failed` (приоритет: сбой чтения cookies → бот-челлендж → сбой
EJS-решателя → 429) с подсказками в
`domain.*` каталога i18n; классифицируются обе фазы `jobRunner` и `probeUrl`.
При TCC-маркерах в выводе («could not find … cookies database», «Operation not
permitted») к `cookies_failed` добавляется подсказка про Full Disk Access
(`cookies.fdaHint`; детект — `isFdaBlocked`).

**Preflight:** выбор браузера запускает `cookies:check` (IPC) —
`cookiesAccessStatus` (`downloader/browserAccess.ts`) отличает TCC-блокировку
(`no_access`) от отсутствия браузера (`not_found`) и сразу показывает Toast с
решением, не дожидаясь сбоя yt-dlp.

**Прозрачность:** описание cookies (назначение + Keychain-промпт + файл) — в тултипе иконки ⓘ
у `CookiesSelect` (hover/фокус; `cookies.hint` / `cookies.keychainHint` / `cookies.fileHint`
в каталоге i18n) — назначение cookies раскрывается до включения, под контролом
ничего не дублируется; там же — ссылка «Проблемы с cookies?» на README-инструкцию
(`app:openHelp`). Пользовательские тексты — раздел «Приватность
и cookies» в README и `PRIVACY.md` (ru/en); новые тексты про cookies держим там
и в i18n.

**Грабли macOS (TCC и cookies):** macOS блокирует чтение данных браузера без
**Full Disk Access** — и Safari, и Chrome (проверено: `ls` на каталоге браузера
даёт «Operation not permitted», yt-dlp маскирует это как «could not find …
cookies database»). FDA выдаётся вручную: System Settings → Privacy & Security →
Full Disk Access → yt-desktop (в dev-режиме — терминал/VS Code). Чтение cookies
Chromium-браузеров дополнительно требует расшифровки через Keychain — при
первом запуске yt-dlp покажет нативный промпт («Разрешить всегда»). Firefox —
самый беспроблемный (cookies.sqlite без шифрования). Браузеры вне списка yt-dlp
(например, Яндекс.Браузер) — только через `cookies.txt` (настройка `cookiesFile`,
диалог через `files:pickFile`).

**Грабли TCC и ad-hoc подписи (cdhash):** разрешение Full Disk Access привязано
к код-подписи бинаря (cdhash). Приложение подписывается **ad-hoc**
(`scripts/after-sign.mjs` переподписывает `.app` после штатной подписи
electron-builder), поэтому после **каждой пересборки** cdhash меняется и прежний
FDA-доступ перестаёт действовать — при этом тумблер в настройках macOS выглядит
включённым, а доступ молча запрещён (воспроизведено: grant от 12-10 не работал
на сборку от 12-11). Лечится удалением записи и повторным добавлением `.app` в
Full Disk Access + перезапуском. В dev-режиме приложение работает как
`com.github.Electron` — FDA нужно выдать `node_modules/electron/dist/Electron.app`
или терминалу, из которого запускается `npm run dev`. UI-помощники: preflight
`cookies:check` при выборе/загрузке браузера (`CookiesSelect`, useEffect —
проверяет и сохранённое значение) и кнопка «Открыть настройки Full Disk Access…»
при ошибке `cookies_failed` (`app:openPrivacySettings` → deep link в System
Settings). Хук `after-sign.mjs` печатает предупреждение о перевыдаче FDA при
каждой сборке (cdhash меняется → запись в TCC нужно пересоздавать: «−» затем «+»).

#### YouTube n-челлендж (EJS): бинари нужно держать свежими

YouTube решает антибот-челленджи скриптами `yt-dlp-ejs` (EJS) во внешнем
JS-рантайме (deno). Симптомы устаревшей связки yt-dlp ↔ yt-dlp-ejs ↔ deno:
`WARNING: n challenge solving failed` → `ERROR: The page needs to be reloaded`
(классифицируется `challenge_failed` — подсказка «обновите бинари»). Проверено на
живом кейсе: yt-dlp 2026.08.19 (solver v0.8.0) падал в deno 2.9.7 с
`TypeError: a.addOnDisposeCallback is not a function`; yt-dlp 2026.12.06
(solver v0.9.0) лечит. Механизмы поддержки:

- `node scripts/fetch-bins.mjs --only yt-dlp` (и `--only deno`) — обновление
  sidecar-бинарей;
- `remoteComponentsArgs()` (`formats.ts`) добавляет `--remote-components ejs:github`
  во все три запуска yt-dlp — solver-скрипты подтягиваются автоматически
  (wiki EJS рекомендует именно это);
- в `release.yml` ключ кэша бинарей ротируется по неделям (`date +%Y-%W`): без
  ротации кэш не протухает и релизы упаковывают устаревший yt-dlp (так и
  произошло — декабрьский функционал с августовским бинарём).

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

#### Плейлисты: разворачивание в N задач, а не одна задача на весь плейлист

Ссылка плейлиста (или канала) больше не качается как «первое видео»: `--no-playlist`
в ядре загрузки **сохранён намеренно** (одна задача = один файл = один прогресс),
а плейлист разворачивается в N обычных задач на уровне пробы/создания.

- **Проба** (`worker.probeMedia`): URL «похож на плейлист» (`looksLikePlaylistUrl`:
  `list=`, `/playlist`, `/channel/`, `/@`, `/user/`) → быстрая `yt-dlp -J --flat-playlist`
  (один запрос, без резолва форматов каждого ролика) → `PlaylistProbeResult` из
  `summarizePlaylist` (`formats.ts`). Не плейлист / `forceVideo` → обычная полная проба
  видео. `watch?v=…&list=…` возвращает `hasSingleVideo` — UI показывает переключатель
  «Это видео / Весь плейлист» («Это видео» перепрашивает с `forceVideo: true`).
- **Создание** (`worker.createJobs`, IPC `jobs:createMany`): каждому элементу — своя
  задача с общим `playlist: { id, title, index, total }` (uuid группы генерирует main).
  Заголовок берётся из flat-пробы → **фаза получения названия пропускается** (экономия
  запуска yt-dlp на ролик). Дубли URL внутри запроса отбрасываются до создания —
  `index`/`total` согласованы. Качество для плейлиста — tier без `videoHeight`:
  работает существующий фолбэк `LEGACY_TIER_CAP` в `buildYtdlpArgs`.
- **Файлы** (`renameDownloadedFile`): для плейлиста — подпапка с названием + префикс
  индекса («Плейлист/01 - Заголовок.mp4»); одиночные видео — как раньше, в корень.
- **Таблица загрузок**: `JobsTable.groupJobs` группирует задачи по `playlist.id`
  (позиция группы — по самой свежей задаче, внутри — по `playlist.index`);
  `PlaylistGroup` — сворачиваемая шапка с агрегатным прогрессом и действиями
  «отменить все / повторить ошибки / удалить плейлист» (двухшаговое подтверждение).
  Повтор задачи (`handleRetry`) сохраняет `title`/`playlist` — повтор остаётся в группе.
- **Уведомления**: поштучные для задач с `playlist` молчат (иначе спам на 50 роликов);
  `JobStore` публикует `groupFinished` (сводка `summarizeGroup`), когда в группе не
  остаётся активных задач → одно оповещение `groupNotificationFor` («Плейлист скачан /
  скачан частично»). Всё отменено (`done + error == 0`) — не оповещаем.

**Грабли:** flat-проба обязана идти **до** полной — полная проба плейлиста резолвит
форматы всех роликов (минуты на крупный плейлист и rate-limit YouTube). `summarizePlaylist`
возвращает `null` для не-плейлистов — вызывающий молча падает на видео-пробу (поэтому
режим `playlist` фейкового yt-dlp отдаёт плейлист только для `--flat-playlist`).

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

#### Превью ролика: previewUrl + thumbnailUrl в ProbeResult

`ProbeResult.previewUrl` — лучшее изображение из массива `thumbnails` yt-dlp (максимум по
`width × height`, тай-брейк по `preference`; чистая функция `pickPreviewThumbnail` в `formats.ts`).
Если превью нет — фолбэк на `thumbnailUrl` (одиночное поле `thumbnail` из yt-dlp); оба `null`,
если ролик без картинок. В `DownloadForm` превью рендерится рядом с табами «Видео / Аудио»:
не шире 40% формы (`max-w-[40%]`), высота автоматическая (`h-auto`); битая картинка прячется
по `onError`, чтобы не маячила сломанная иконка.

#### `extraResources` ломает подпись → afterSign-хук

`electron-builder` подписывает `.app` **до** копирования `extraResources` (бинари в `Resources/bin/`).
Итоговая подпись не покрывает ресурсы → `spctl` «code has no resources but signature indicates they must be present».
Решение: хук `afterSign` в `scripts/after-sign.mjs` переподписывает `.app` (`codesign --force --deep --sign -`)
**после** штатной подписи electron-builder, но **до** упаковки DMG/ZIP — артефакты содержат корректную подпись.

#### electron-builder в CI пытается сам публиковать релиз → `--publish never`

В GitHub Actions `CI=true`, и electron-builder включает implicit publishing
(«Implicit publishing triggered by CI detection»): после сборки dmg/zip он
пытается залить их на GitHub Releases и падает с «GitHub Personal Access Token
is not set», если `GH_TOKEN` не задан. Публикацию в релиз и так делает
`softprops/action-gh-release` — поэтому сборка идёт с `--publish never`
(в `build:mac` для локальных сборок; в workflow electron-builder вызывается
напрямую — `npm run build && npx electron-builder --mac --publish never`).

**Грабли: флаг должен попасть в electron-builder ровно один раз!** yargs
склеивает повторённый флаг в массив `["never","never"]`, проверка
`publish !== "never"` в `PublishManager` проваливается и implicit publishing
включается снова — сборка падает уже **после** сборки dmg/zip, и артефакты не
выгружаются (так релизы v0.7.0/v0.8.0 вышли с одними архивами исходников).
Поэтому workflow не передаёт флаг через `npm run build:mac -- --publish never`
(в новых тегах `build:mac` уже содержит флаг → дубль → массив): шаг сборки
вызывает `electron-builder` напрямую, что корректно и для достройки старых
тегов через `workflow_dispatch` (в старых тегах `build:mac` мог быть без флага).

#### Homebrew-бинари непригодны для sidecar

Бинари из Homebrew динамически ссылаются на `/opt/homebrew/Cellar/...`.
В запечатанном `.app` эти пути не существуют → краш.
Используйте только статические сборки (evermeet.cx, martin-riedl.de, GitHub Releases).

#### Tailwind CSS: порядок импортов

В `src/renderer/src/index.css` директива `@import "tailwindcss"` **должна быть первой строкой**.
Иначе Tailwind не генерирует стили. Также добавлено `@source "../src"` для purge.

#### Тема интерфейса: через `nativeTheme`, палитра — семантические токены

Тема (`light` / `dark` / `system`, поле `theme` в `AppSettings`) применяется в main через
`nativeTheme.themeSource` (`settings.ts` → `applyThemeSource()`). Это **напрямую** управляет
`prefers-color-scheme` в renderer, поэтому в компонентах используется штатный `dark:`-вариант
Tailwind 4 (media-query) — никаких `@custom-variant` и класса `.dark` на `<html>` не нужно!
Преимущества: нет вспышки светлой темы при старте, смена темы macOS применяется живьём,
рамки окна и скроллбары адаптируются (`color-scheme: light dark` в `index.css`).

**Палитра — семантические токены в `index.css`** (`@theme inline` + `:root` и media-query):
`page` / `surface` / `surface-2` / `surface-3` (поверхности), `line` / `line-strong` (границы),
`ink` / `ink-2` / `ink-3` / `ink-4` / `ink-inverse` (текст), `accent` / `accent-hover` /
`accent-2` / `danger` / `warn` (акценты). Для заливок с белым текстом (кнопки, активные сегменты)
— отдельная пара `accent-solid` / `accent-solid-hover`: держит контраст AA в обеих темах
(в тёмной `--accent` давал 3.1:1 с белым — AA-fail). Компоненты используют **только** семантические классы
(`bg-surface`, `text-ink`, `border-line`, `bg-accent/15` — мягкие заливки через opacity-модификатор)
и **не содержат** `dark:`-классов и сырых цветов палитры: обе темы задаются исключительно
значениями переменных в `index.css` (тёмная — малыми дельтами яркости поверхностей и приглушёнными
рамками, текстовая шкала 1:1 по ролям с контрастом AA). Новые компоненты — только токены!
Фокус с клавиатуры — глобальное правило `:focus-visible` в `index.css`; не гасите его
`outline-none` в компонентах.

Переключатель — `ThemeToggle.tsx` (правый верхний угол шапки): трёхпозиционный сегментированный
слайдер «системная → светлая → тёмная» (иконки монитора/солнца/луны, порядок позиций —
`THEME_SLIDER_ORDER`) со скользящим бегунком. Хром повторяет `LanguageSelect` (`rounded-lg`,
`border-line bg-surface-2`, высота 38px), сегменты — `min-w-9` с зазором `gap-1`; клик по сегменту
ставит тему напрямую, выбор персистится в `settings.json`. Чистая логика позиций — `lib/theme.ts`
(`THEME_SLIDER_ORDER`,
`themeIndex`), покрыта тестами (`tests/theme.test.ts`); метки тем — в каталоге i18n.
Слайд бегунка переживает transition-окно `theme-anim` благодаря усиленному правилу
`html.theme-anim .theme-seg-thumb` в `index.css`: иначе `!important` глобального transition
отключает `transform`-анимацию, и бегунок прыгает без движения.

**Плавное переключение — transition-окно классом `theme-anim`.** Цвета перетекают через CSS
`transition` на цветовых свойствах (`background-color`, `color`, `border-color`, `fill`, `stroke`,
`box-shadow`): `setTheme` (`stores/settings.ts`) добавляет класс `theme-anim` на `<html>` **до**
IPC (media-query переключается асинхронно — transition должен быть активен в момент смены
значений переменных) и снимает через 400 мс. Правило в `index.css` — с `!important`, иначе
`transition-colors` у кнопок перебивают его и дают двойное сглаживание. `prefers-reduced-motion`
отключает анимацию; старт приложения не анимируется (класс включается только по клику);
фоновая смена системной темы macOS остаётся мгновенной (окно не открыто).

#### Интернационализация: каталоги `shared/i18n`, язык в настройках

Языки — `ru` / `en` (поле `language` в `AppSettings`, персист в `settings.json`). Дефолт —
`detectLanguage(app.getLocale())`: `ru*` → русский, всё остальное (en и неизвестные локали) →
английский; сохранённое значение приоритетнее. В renderer начальное значение —
`detectLanguage(navigator.language)`, чтобы не было вспышки чужого языка до `settings:get`.

Каталоги сообщений — `src/shared/i18n/` (общие для main и renderer): `ru.ts` — источник истины
(`export type Messages = typeof ru`), `en.ts` типизируется по `Messages` — компилятор требует
полный паритет ключей и сигнатур интерполяции (шаблоны — типизированные функции, например
`domain.ytdlpExit(code, tail)`). Renderer берёт каталог хуком `useMessages()` (`hooks/useMessages.ts`,
реактивно к `settings.language`); в компонентах **нет** захардкоженных строк — только `m.*`.
Переключатель — `LanguageSelect.tsx` (дропдаун правее `ThemeToggle`, названия — эндонимы
«Русский»/«English», выбор персистится сразу через `settings:set`).

Main: язык инжектируется DI-паттерном `downloadsDir` — `initWorker({ language: () => getSettings().language })`
(шаблоны ошибок yt-dlp и `errorDetail` в `jobRunner`/`jobStore`/`worker`) и `initNotifications(getLang)`
для оповещений; дефолт зависимостей — `ru` (тесты домена пишутся на русском). Сообщения zod-схем —
стабильные ключи (`invalid_url`, `empty_path`), переводятся в `safeHandle` (ipc.ts) по текущему языку.
`formatBytes`/`formatDate` принимают каталог (`Messages`) — единицы (КБ/МБ) и локаль даты берутся из него.

#### Выделение текста запрещено (user-select)

В `index.css` глобально запрещено выделение текста (`body { user-select: none }`) — это
десктопное приложение, случайное выделение при кликах выглядит как баг. Исключения —
`input, textarea` (`user-select: text`) и класс `.selectable` (названия задач, текст ошибок:
пользователь должен иметь возможность скопировать сообщение). В остальных компонентах
выделение не возвращайте.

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
- Выделение текста запрещено глобально (`user-select: none`), исключения — `input, textarea` и `.selectable` (текст ошибок)
- Prettier — `.prettierrc` (плагин `prettier-plugin-tailwindcss` сортирует Tailwind-классы); ESLint — `eslint.config.mjs`. `CHANGELOG.md` — в `.prettierignore`: его генерирует release-please в своём формате markdown, Prettier и бот переписывали бы файл друг за другом (ломает проверку `format:check` на release-PR)
- `strict: true` в `tsconfig.web.json`/`tsconfig.node.json` (project references **не наследуют** корневой tsconfig!); типы проверяет `npm run typecheck`
- Тесты — **vitest** (`tests/`), фейковый yt-dlp — `tests/fixtures/fake-yt-dlp.mjs`; компонентные тесты — jsdom + Testing Library (директива `@vitest-environment jsdom`)
- IPC-валидация через **zod** (см. `shared/types.ts`)
- Состояние renderer — **Zustand** (`stores/jobs.ts`, `stores/settings.ts`)
- `resources/bin/` — gitignored (бинари скачиваются отдельно `npm run fetch-bins`)
- `build/entitlements.mac.plist` — required для `build:mac` (hardened runtime)
- `resources/icon.icns` — required для `build:mac` (генерируется `python3 scripts/gen-icon.py`)

### Релизы и git-процесс (semver + GitHub Actions)

История `main` сведена к единому коммиту (baseline `v0.5.0`). Дальше версии и
release notes собирает **release-please** автоматически.

- Прямой push в `main` запрещён (ruleset `protect-main` на GitHub + локальный
  pre-push hook из `.githooks/`, включается npm-скриптом `prepare`). Всё — через
  ветки и PR; squash-мерж; обязательный зелёный статус-чек **CI**
- **Заголовок PR — Conventional Commits** (его валидирует workflow `PR title`,
  squash-заголовок становится сообщением коммита и управляет bump'ом версии):
  `feat:` → minor, `fix:` → patch, `feat!:`/`BREAKING CHANGE` → major,
  `chore:`/`docs:`/`refactor:`/`test:`/`ci:` — без релиза. Подробности —
  `.github/CONTRIBUTING.md`
- Workflow `Release` (`.github/workflows/release.yml`): job `release-please`
  ведёт PR «Release vX.Y.Z» (bump в `package.json` + `CHANGELOG.md`); merge
  этого PR создаёт тег и GitHub Release с notes. Job `build` собирает macOS
  dmg/zip (кэш `resources/bin/` против rate-limit'а evermeet.cx) и прикладывает
  артефакты к Release. Версию руками не поднимаем!
- Ручная достройка/пересборка артефактов: workflow `Release` запускается и
  вручную (`workflow_dispatch`) с инпутом `tag` (например, `v0.6.0`) — job `build`
  собирает `.app` из исходников этого тега и прикладывает dmg/zip к существующему
  релизу (артефакты с теми же именами перезаписываются). Пригодится, если
  автоматический прогон упал (macOS-раннер, 429 от evermeet.cx).
- Релиз `v0.5.0` — baseline: только исходники (Source code), без бинарных
  артефактов; dmg/zip прикладываются начиная с `v0.6.0`.
- Job `release-please` работает на секрете `RELEASE_PLEASE_TOKEN` (fine-grained
  PAT владельца: Contents + Pull requests: Read and write на репозиторий), а не
  на `GITHUB_TOKEN`: встроенный токен не имеет права создавать PR (настройка
  «Allow GitHub Actions to create and approve pull requests») и не запускает
  workflows на своих событиях — CI не прогнался бы на release-PR, а ruleset
  `protect-main` требует зелёный чек CI. PAT истекает: при ошибках авторизации
  перевыпустите токен и обновите секрет.
- Конфиг semver — `release-please-config.json` + `.release-please-manifest.json`
  (версия `0.5.0` соответствует baseline-тегу). Теги — строго `vX.Y.Z`:
  `include-component-in-tag: false` (иначе release-please создаёт тег вида
  `yt-desktop-vX.Y.Z`), имя релиза — `vX.Y.Z` (`include-v-in-release-name: true`)

### Тесты

```bash
npm test            # vitest run — 218 тестов
npm run test:watch  # watch mode
```

Покрытие: парсер прогресса (`progress.test.ts`), логика форматов + `--js-runtimes` (`formats.test.ts`), файловые операции и `sanitizeFileName` (`files.test.ts`), воркер — очередь, фазы, отмена, удаление, события (`worker.test.ts`) на фейковом yt-dlp (`tests/fixtures/fake-yt-dlp.mjs`, режимы задаются `FAKE_YTDLP_MODE`), настройки с моком electron (`settings.test.ts`), `tailLines` (`ytDlp.test.ts`), ошибки IPC (`errors.test.ts`), согласование формы с форматами (`reconcileProbe.test.ts`), переключатель темы (`theme.test.ts` — порядок позиций слайдера; `themeToggle.test.tsx` — компонентный smoke: сегменты, `aria-checked`, персист через `settings:set`), компонентный smoke-тест формы загрузки (`downloadForm.test.tsx`, jsdom + Testing Library; ловит краш/белый экран при пробе метаданных, кнопка настроек Full Disk Access и ссылка на инструкцию при cookies_failed), оповещения о завершении/ошибке загрузки (`notifications.test.ts` — `notificationFor` + подписка на jobEvents с моком electron), персист истории задач (`jobStorage.test.ts` — файловое хранилище, `jobStore.test.ts` — дебаунс записи и восстановление), авто-продолжение после перезапуска (`worker.test.ts`, describe «персист истории задач»), интернационализация (`i18n.test.ts` — детект языка, паритет каталогов ru/en, полнота подписей; en-кейс формы — в `downloadForm.test.tsx`), футер с версией (`appFooter.test.tsx`), ошибки YouTube и cookies (`ytdlpErrors.test.ts` — классификатор bot-check/429/сбоя cookies/FDA-подсказка при TCC-блокировке/challenge_failed (EJS), `browserAccess.test.ts` — preflight-доступ: ok/no_access/not_found, `formats.test.ts` — `cookiesArgs` (браузер и cookies.txt, приоритет файла) и `remoteComponentsArgs`, `worker.test.ts` — cookies и `--remote-components` во всех фазах yt-dlp, классификация challenge_failed, `cookiesSelect.test.tsx` — выбор браузера, файл cookies.txt, preflight-тосты (в т.ч. проверка сохранённого браузера при старте), тултип описания, ссылка на инструкцию в тултипе), UX и доступность (`jobActions.test.tsx` — двухшаговое удаление и retry, `jobProgressBar.test.tsx` — ARIA progressbar и live-статус очереди, `toast.test.tsx` — кнопка закрытия, авто-скрытие и пауза при наведении, `downloadsDirSelect.test.tsx` — выбор папки загрузок, `jobRow.test.tsx` — копирование текста ошибки в буфер).
