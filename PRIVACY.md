# Политика конфиденциальности / Privacy Policy

## Русский

**YT Desktop** — десктопное приложение с открытым исходным кодом. Приложение работает целиком на вашем компьютере и не отправляет разработчику никаких данных.

### Какие данные обрабатываются

- **Cookies браузера (опционально).** Если вы включите настройку «Cookies YouTube», приложение прочитает cookies выбранного вами браузера (или указанный вами файл `cookies.txt`) и передаст их встроенному инструменту yt-dlp исключительно для аутентификации запросов к YouTube. Cookies не сохраняются приложением, не копируются и не передаются третьим лицам; в настройках (`settings.json`) хранится только имя выбранного браузера или путь к файлу `cookies.txt` (файл вы создаёте сами и можете удалить его в любой момент).
- **Настройки и история загрузок** хранятся локально в папке данных приложения (`~/Library/Application Support/YT Desktop`: `settings.json`, `jobs.json`) и никуда не отправляются.

### Чего приложение НЕ делает

- Нет телеметрии, аналитики, рекламы и внешних сервисов.
- Нет аккаунтов и регистрации.
- Нет сетевых запросов, кроме обращений к источникам видео (например, YouTube) через yt-dlp.

### Ваши права

Удалите настройки и историю, удалив файлы `settings.json` и `jobs.json` из папки данных приложения (Finder → Переход → Переход к папке → `~/Library/Application Support/YT Desktop`) или просто удалив приложение.

## English

**YT Desktop** is an open-source desktop application. It runs entirely on your computer and sends no data to the developer.

### What data is processed

- **Browser cookies (optional).** If you enable the "YouTube cookies" setting, the app reads cookies of the browser you choose (or a `cookies.txt` file you specify) and passes them to the bundled yt-dlp tool solely to authenticate YouTube requests. Cookies are never stored, copied, or shared by the app; only the name of the chosen browser or the path to the `cookies.txt` file is kept in the settings (`settings.json`) (you create the file yourself and can delete it at any time).
- **Settings and download history** are stored locally in the app data folder (`~/Library/Application Support/YT Desktop`: `settings.json`, `jobs.json`) and never sent anywhere.

### What the app does NOT do

- No telemetry, analytics, ads, or external services.
- No accounts or registration.
- No network requests except fetching videos from their sources (e.g. YouTube) via yt-dlp.

### Your rights

Delete the settings and history by removing `settings.json` and `jobs.json` from the app data folder (Finder → Go → Go to Folder → `~/Library/Application Support/YT Desktop`) or by deleting the app itself.
