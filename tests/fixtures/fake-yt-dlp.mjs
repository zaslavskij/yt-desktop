#!/usr/bin/env node
/**
 * Фейковый yt-dlp для тестов воркера (порт из yt-downloader).
 *
 * Режимы (env FAKE_YTDLP_MODE):
 *   ok            — по умолчанию: печатает заголовок, «качает» файл с прогрессом
 *   fail          — пишет частичный файл и падает с exit 3
 *   hang          — пишет частичный файл и «висит» до сигнала
 *   ignore-sigterm — как hang, но игнорирует SIGTERM
 *   title-hang    — висит на фазе заголовка (--print)
 *   probe-fail    — падает на фазе пробы (-J)
 *   probe-broken  — на фазе пробы печатает невалидный JSON
 *   probe-hang    — висит на фазе пробы
 *   botcheck      — падает во всех фазах: «Sign in to confirm you're not a bot»
 *   botcheck-dl   — как botcheck, но только на фазе загрузки
 *   ratelimit     — падает во всех фазах: HTTP Error 429
 *   cookiesfail   — падает во всех фазах: не удалось прочитать cookies браузера
 *
 * FAKE_YTDLP_LOG — путь к логу запусков.
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const mode = process.env.FAKE_YTDLP_MODE ?? "ok";
const isTitle = args.includes("--print");
const isProbe = args.includes("-J") || args.includes("--dump-json");
const isFlatPlaylist = args.includes("--flat-playlist");
const outputIdx = args.indexOf("--output");
const outputTemplate = outputIdx !== -1 ? args[outputIdx + 1] : null;
const ext = args.includes("--extract-audio") ? "mp3" : "mp4";

const outFile = outputTemplate
  ? outputTemplate.replace("%(ext)s", ext)
  : "out.bin";
const jobId = path.basename(outFile).replace(/\.[^.]+$/, "");

const fakeInfo = {
  title: "Fake Video",
  duration: 337,
  thumbnail: "https://i.ytimg.com/vi/fake/hqdefault.jpg",
  thumbnails: [
    {
      url: "https://i.ytimg.com/vi/fake/mqdefault.jpg",
      width: 320,
      height: 180,
      preference: -1,
    },
    {
      url: "https://i.ytimg.com/vi/fake/maxresdefault.jpg",
      width: 1280,
      height: 720,
      preference: 10,
    },
  ],
  formats: [
    {
      format_id: "401",
      vcodec: "vp09.00.12.08",
      acodec: "none",
      height: 2160,
      protocol: "https",
    },
    {
      format_id: "137",
      vcodec: "avc1.640028",
      acodec: "none",
      height: 1080,
      protocol: "https",
    },
    {
      format_id: "136",
      vcodec: "avc1.4D401F",
      acodec: "none",
      height: 720,
      protocol: "https",
    },
    {
      format_id: "140",
      vcodec: "none",
      acodec: "mp4a.40.2",
      protocol: "https",
    },
    { format_id: "sb0", vcodec: "images", acodec: "none", protocol: "mhtml" },
  ],
};

const phase = isTitle ? "title" : isProbe ? "probe" : "download";

/** Flat-проба плейлиста (режим playlist): состав с дублем и битой записью. */
const fakePlaylist = {
  _type: "playlist",
  title: "Fake Playlist",
  thumbnail: "https://i.ytimg.com/vi/fake/hqdefault.jpg",
  entries: [
    {
      id: "fake0000001",
      url: "https://www.youtube.com/watch?v=fake0000001",
      title: "Fake Video 1",
      duration: 100,
    },
    {
      id: "fake0000002",
      webpage_url: "https://www.youtube.com/watch?v=fake0000002",
      title: "Fake Video 2",
      duration: 200,
      thumbnail: "https://i.ytimg.com/vi/fake/hqdefault.jpg",
    },
    // дубликат id — должен отфильтроваться
    { id: "fake0000001", title: "Дубликат", duration: 100 },
    null,
    // без URL и валидного YouTube-id — должен отфильтроваться
    { id: "zzz", title: "Без URL", duration: 50 },
  ],
};

/** Ошибки YouTube: падают во всех фазах с соответствующим выводом stderr. */
const youtubeFailures = {
  botcheck:
    "ERROR: [youtube] test: Sign in to confirm you're not a bot. Use --cookies-from-browser or --cookies for the authentication.",
  ratelimit:
    "WARNING: [youtube] test: Unable to download webpage: HTTP Error 429: Too Many Requests (caused by <HTTPError 429: Too Many Requests>)",
  cookiesfail:
    "ERROR: unable to extract cookies from chrome: could not find cookies database",
  // Реальный вывод продакшена: падение EJS-решателя n-челленджа
  challenge:
    "WARNING: [youtube] test: n challenge solving failed: Some formats may be missing. Ensure you have a supported JavaScript runtime and challenge solver script distribution installed. For more details, refer to https://github.com/yt-dlp/yt-dlp/wiki/EJS\nERROR: [youtube] test: The page needs to be reloaded.",
};

if (process.env.FAKE_YTDLP_LOG) {
  fs.appendFileSync(process.env.FAKE_YTDLP_LOG, `${phase}:${jobId}\n`);
  fs.appendFileSync(
    process.env.FAKE_YTDLP_LOG,
    `args:${phase}:${args.join(" ")}\n`,
  );
}

if (youtubeFailures[mode]) {
  console.error(youtubeFailures[mode]);
  process.exit(1);
}

if (isProbe) {
  if (mode === "playlist") {
    // flat-проба — состав плейлиста; полная проба — одиночное видео
    if (isFlatPlaylist) {
      console.log(JSON.stringify(fakePlaylist));
    } else {
      console.log(JSON.stringify(fakeInfo));
    }
    process.exit(0);
  }
  if (mode === "playlist-video" && isFlatPlaylist) {
    // flat-проба вернула одиночное видео (не плейлист) — вызывающий
    // должен перейти на обычную пробу
    console.log(
      JSON.stringify({ _type: "video", id: "fake", title: "Fake Video" }),
    );
    process.exit(0);
  }
  if (mode === "probe-fail") {
    console.error("fake yt-dlp: probe error");
    process.exit(1);
  } else if (mode === "probe-broken") {
    console.log("this is not json");
    process.exit(0);
  } else if (mode === "probe-hang") {
    setTimeout(() => process.exit(0), 60_000);
  } else {
    console.log(JSON.stringify(fakeInfo));
    process.exit(0);
  }
} else if (isTitle) {
  if (mode === "title-hang") {
    setTimeout(() => process.exit(0), 60_000);
  } else {
    console.log("Fake Video");
    process.exit(0);
  }
} else if (mode === "botcheck-dl") {
  console.error(youtubeFailures.botcheck);
  process.exit(1);
} else if (mode === "fail") {
  fs.writeFileSync(`${outFile}.part`, "PARTIAL");
  console.error("fake yt-dlp: simulated failure");
  process.exit(3);
} else if (mode === "hang") {
  fs.writeFileSync(`${outFile}.part`, "PARTIAL");
  console.log("[download]  10.0% of 10.00MiB at 1.00MiB/s");
  setTimeout(() => process.exit(0), 60_000);
} else if (mode === "ignore-sigterm") {
  process.on("SIGTERM", () => {});
  fs.writeFileSync(`${outFile}.part`, "PARTIAL");
  console.log("[download]  10.0% of 10.00MiB at 1.00MiB/s");
  setTimeout(() => process.exit(0), 600_000);
} else {
  console.log("[download]   0.0% of 10.00MiB at 1.00MiB/s");
  console.log("[download]  55.5% of 10.00MiB at 2.34MiB/s");
  fs.writeFileSync(outFile, "FAKE VIDEO CONTENT");
  console.log("[download] 100.0% of 10.00MiB at 2.34MiB/s");
  process.exit(0);
}
