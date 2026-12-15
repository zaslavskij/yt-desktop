/**
 * Каталог сообщений на русском — источник истины для ключей.
 * Тип Messages выводится из этого объекта: en.ts обязан повторять его
 * полностью (компилятор проверит несовпадение ключей и сигнатур).
 */
import type {
  AudioQuality,
  CookiesBrowser,
  ErrorCode,
  VideoQuality,
} from "../types";

export const ru = {
  app: {
    tagline: "Загрузчик видео",
    downloadsTitle: "Загрузки",
    version: (v: string) => `Версия ${v}`,
  },
  empty: {
    title: "Пока нет загрузок",
    hint: "Вставьте ссылку выше, чтобы начать",
  },
  language: {
    /** Короткая подпись над контролом в шапке. */
    caption: "Язык",
    label: "Язык интерфейса",
  },
  /** Cookies YouTube: выбор браузера для --cookies-from-browser. */
  cookies: {
    caption: "Cookies",
    label: "Cookies YouTube",
    tooltipLabel: "О cookies YouTube",
    off: "Не использовать",
    hint: "Cookies читаются из вашего браузера только для запросов к YouTube (yt-dlp) — приложение их не сохраняет и не передаёт третьим лицам.",
    keychainHint:
      "macOS может запросить доступ к Keychain — выберите «Разрешить всегда».",
    /** Подсказка при TCC-блокировке данных браузера (cookies_failed + «could not find» и т. п.). */
    fdaHint:
      "Если браузер установлен — это блокировка macOS (Full Disk Access). Важно: тумблер может быть включён, но запись привязана к старой сборке — выделите приложение в «Системные настройки → Конфиденциальность и безопасность → Полный доступ к диску» (yt-desktop; в dev-режиме — Electron или терминал запуска), нажмите «−», затем «+» и добавьте его заново, перезапустите приложение. Альтернатива без Full Disk Access — файл cookies.txt.",
    /** Preflight-проверка доступа к данным браузера (cookies:check). */
    checkNoAccess: (browser: string) =>
      `Нет доступа к данным ${browser}: macOS блокирует чтение cookies. Тумблер Full Disk Access может быть включён, но запись привязана к старой сборке: выделите приложение в «Системные настройки → Конфиденциальность и безопасность → Полный доступ к диску», нажмите «−», затем «+» и добавьте .app заново, перезапустите приложение. Альтернатива — файл cookies.txt.`,
    /** Кнопка быстрого перехода к настройкам Full Disk Access (ошибка cookies_failed). */
    openSettings: "Открыть настройки Full Disk Access…",
    /** Ссылка на полную инструкцию «Если cookies не работают» (README). */
    helpLink: "Проблемы с cookies? Открыть инструкцию",
    helpAction: "Полная инструкция",
    checkNotFound: (browser: string) =>
      `Браузер ${browser} не найден — проверьте, что он установлен и в нём есть профиль.`,
    /** Фолбэк cookies.txt (--cookies) для неподдерживаемых браузеров и TCC-блокировок. */
    fileCaption: "Файл cookies",
    fileLabel: "Файл cookies.txt (формат Netscape)",
    filePick: "Выбрать файл…",
    fileClear: "Убрать файл",
    fileHint:
      "Альтернатива чтению из браузера — например, для Яндекс.Браузера (yt-dlp его не читает) или если macOS блокирует доступ: экспортируйте cookies.txt расширением браузера.",
    chrome: "Chrome",
    safari: "Safari",
    firefox: "Firefox",
    edge: "Edge",
    brave: "Brave",
    opera: "Opera",
    vivaldi: "Vivaldi",
    chromium: "Chromium",
  } satisfies Record<
    | "caption"
    | "label"
    | "tooltipLabel"
    | "off"
    | "hint"
    | "keychainHint"
    | "fdaHint"
    | "checkNoAccess"
    | "checkNotFound"
    | "openSettings"
    | "helpLink"
    | "helpAction"
    | "fileCaption"
    | "fileLabel"
    | "filePick"
    | "fileClear"
    | "fileHint"
    | CookiesBrowser,
    string | ((browser: string) => string)
  >,
  theme: {
    light: "Светлая",
    dark: "Тёмная",
    system: "Системная",
    /** Короткая подпись над контролом в шапке. */
    caption: "Тема",
    /** Общий title/aria-label переключателя темы (группа сегментов). */
    label: "Тема интерфейса",
  },
  labels: {
    error: {
      cancelled: "Отменено",
      title_failed: "Не удалось получить название",
      download_failed: "Ошибка загрузки",
      file_missing: "Файл не найден",
      auth_required: "Требуется вход в YouTube",
      rate_limited: "YouTube ограничил запросы",
      cookies_failed: "Не удалось прочитать cookies",
      challenge_failed: "Не удалось решить JS-челлендж YouTube",
      unknown: "Неизвестная ошибка",
    } satisfies Record<ErrorCode, string>,
    videoQuality: {
      max: "Максимальное",
      medium: "Среднее",
      min: "Минимальное",
    } satisfies Record<VideoQuality, string>,
    audioQuality: {
      high: "Высокое",
      low: "Низкое",
    } satisfies Record<AudioQuality, string>,
  },
  form: {
    urlLabel: "Ссылка на видео",
    probeFetch: "Получить метаданные",
    probeAnalyzing: "Анализ…",
    probeRefresh: "Обновить",
    probeRetry: "Повторить",
    toastBusy: "Дождитесь завершения текущей загрузки",
    toastNeedProbe: "Укажите ссылку и нажмите «Получить метаданные»",
    fetchingMetadata: "Получаем метаданные…",
    error: (msg: string) => `Ошибка: ${msg}`,
    metadataFailed: "Не удалось получить метаданные",
    invalidUrl: "Некорректная ссылка",
    added: "Задача добавлена в очередь",
    previewAlt: (title: string) => `Превью видео: ${title}`,
    typeLabel: "Тип загрузки",
    tabVideo: "Видео",
    tabAudio: "Аудио (MP3)",
    videoQualityLegend: "Качество видео",
    audioQualityLegend: "Качество аудио",
    noAudioTrack: "У ролика нет аудиодорожки — файл будет без звука",
    submit: "Скачать",
  },
  contextMenu: {
    label: "Меню поля ссылки",
    paste: "Вставить",
    clear: "Очистить",
  },
  /** Плейлисты: панель выбора состава и групповые действия в таблице. */
  playlist: {
    modeLabel: "Что скачивать",
    modeVideo: "Это видео",
    modePlaylist: "Весь плейлист",
    entriesLabel: "Состав плейлиста",
    selectAll: "Выбрать все",
    selectNone: "Снять все",
    selectedOf: (selected: number, total: number) =>
      `Выбрано ${selected} из ${total}`,
    alreadyAdded: "Уже добавлен",
    sizeHint: "Оценка размера станет известна при скачивании",
    largeWarning: (n: number) => `Большой плейлист: будет создано ${n} задач`,
    submitVideo: (n: number) => `Скачать ${n} видео`,
    submitAudio: (n: number) => `Скачать ${n} аудио`,
    added: (n: number) => `Добавлено задач: ${n}`,
    empty: "В плейлисте нет доступных видео",
    groupProgress: (done: number, total: number) => `${done} из ${total}`,
    groupCancelAll: "Отменить все",
    groupRetryFailed: "Повторить ошибки",
    groupDelete: "Удалить плейлист",
    groupDeleteConfirm: "Точно удалить все?",
    groupToggle: "Свернуть или развернуть плейлист",
    indexBadge: (index: number) => `№ ${index} в плейлисте`,
  },
  input: {
    clear: "Очистить",
  },
  button: {
    loading: "Загрузка…",
  },
  toast: {
    close: "Закрыть",
  },
  errorBoundary: {
    message: "Что-то пошло не так. Попробуйте перезагрузить приложение.",
    reload: "Перезагрузить",
  },
  job: {
    videoBadge: "Видео",
    queued: "В очереди",
    processing: "Обработка…",
    tableCaption: "Список загрузок",
    tableTitle: "Название",
    tableDate: "Дата",
    tableSize: "Размер",
    tableActions: "Действия",
    showInFinder: "Показать в Finder",
    cancel: "Отмена",
    delete: "Удалить",
    deleteConfirm: "Точно удалить?",
    retry: "Повторить",
    copyError: "Скопировать ошибку",
    copied: "Скопировано",
    progressAria: (title: string) => `Загрузка: ${title}`,
  },
  downloadsDir: {
    label: "Папка загрузок",
    change: "Изменить",
  },
  notifications: {
    doneTitle: "Загрузка завершена",
    errorTitle: "Ошибка загрузки",
    playlistDoneTitle: "Плейлист скачан",
    playlistPartialTitle: "Плейлист скачан частично",
    playlistBody: (title: string, done: number, total: number, error: number) =>
      `«${title}»: скачано ${done} из ${total}${error > 0 ? `, ошибок: ${error}` : ""}`,
  },
  format: {
    locale: "ru-RU",
    kb: "КБ",
    mb: "МБ",
  },
  /** Ключи сообщений zod-схем (переводятся в safeHandle по текущему языку). */
  inputErrors: {
    invalid_url: "Некорректная ссылка",
    empty_path: "Путь не может быть пустым",
    empty_title: "Название не может быть пустым",
  } as Record<string, string>,
  invalidInputFallback: "Некорректные данные",
  /** Шаблоны ошибок доменного слоя (main): yt-dlp и файлы задач. */
  domain: {
    probeExit: (code: number | null, tail: string) =>
      `yt-dlp -J завершился с кодом ${code}${tail ? ` — ${tail}` : ""}`,
    parseMetadata: (msg: string) => `Не удалось разобрать метаданные: ${msg}`,
    titleFailed: (code: number | null, tail: string) =>
      `yt-dlp: не удалось получить заголовок (код ${code})${tail ? ` — ${tail}` : ""}`,
    ytdlpExit: (code: number | null, tail: string) =>
      `yt-dlp завершился с кодом ${code}${tail ? ` — ${tail}` : ""}`,
    fileMissing: "Файл не найден после загрузки",
    fileMissingDetail: "Файл не найден — возможно, удалён или перемещён",
    authRequired: (tail: string) =>
      `YouTube требует подтвердить, что вы не бот. Включите чтение cookies из браузера в настройках (шапка приложения) и повторите${tail ? ` — ${tail}` : ""}`,
    rateLimited: (tail: string) =>
      `YouTube временно ограничил запросы (HTTP 429). Подождите немного или включите чтение cookies из браузера в настройках${tail ? ` — ${tail}` : ""}`,
    challengeFailed: (tail: string) =>
      `Не удалось решить JS-челлендж YouTube (EJS). Обычно помогает обновление yt-dlp: в dev-режиме — «npm run fetch-bins», в готовой сборке — свежая версия приложения${tail ? ` — ${tail}` : ""}`,
    cookiesFailed: (browser: string, tail: string) =>
      `Не удалось прочитать cookies${browser ? ` из браузера ${browser}` : ""}. Убедитесь, что браузер установлен и вы вошли в YouTube${tail ? ` — ${tail}` : ""}`,
  },
};

export type Messages = typeof ru;
