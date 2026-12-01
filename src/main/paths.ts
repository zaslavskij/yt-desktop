import path from "path";
import fs from "fs";
import os from "os";
import { execFileSync } from "child_process";

/**
 * Резолвит путь к sidecar-бинарю (yt-dlp, ffmpeg, ffprobe, deno).
 *
 * Порядок поиска:
 *   1. Переопределение через env (YTDLP_PATH / FFMPEG_PATH / …)
 *   2. В dev-режиме:  resources/bin/<name>
 *   3. В проде:       process.resourcesPath/bin/<name>
 *   4. Fallback: bare name (надеемся на PATH)
 */
/**
 * Путь к sidecar-бинарю в dev-сборке (out/main → ../../resources/bin).
 * Возвращает null вне Electron-окружения (например, в vitest) — там
 * __dirname может отсутствовать (ESM).
 */
function devBinPath(name: string): string | null {
  if (typeof __dirname !== "string") return null;
  const p = path.join(__dirname, "..", "..", "..", "resources", "bin", name);
  return fs.existsSync(p) ? p : null;
}

/** Путь к бинарю в production-сборке (process.resourcesPath/bin). */
function prodBinPath(name: string): string | null {
  const resources = process.resourcesPath;
  if (typeof resources !== "string") return null;
  const p = path.join(resources, "bin", name);
  return fs.existsSync(p) ? p : null;
}

function resolveBin(name: string, envKey: string): string {
  const envVal = process.env[envKey];
  if (envVal && fs.existsSync(envVal)) return envVal;

  // electron-vite dev: __dirname = out/main → ../../resources/bin
  const devPath = devBinPath(name);
  if (devPath) return devPath;

  // production: process.resourcesPath/bin/<name>
  const prodPath = prodBinPath(name);
  if (prodPath) return prodPath;

  // fallback: bare name (ищем в PATH)
  return name;
}

/** Путь к бинарю yt-dlp. */
export function ytdlpBin(): string {
  return resolveBin("yt-dlp", "YTDLP_PATH");
}

/** Путь к бинарю ffmpeg. */
export function ffmpegBin(): string {
  return resolveBin("ffmpeg", "FFMPEG_PATH");
}

/** Путь к бинарю ffprobe. */
export function ffprobeBin(): string {
  return resolveBin("ffprobe", "FFPROBE_PATH");
}

/**
 * Директория, содержащая и ffmpeg, и ffprobe.
 * Возвращает null, если бинари найдены только как bare name
 * (тогда yt-dlp сам ищет в PATH, --ffmpeg-location не нужен).
 */
export function ffmpegDir(): string | null {
  const bin = ffmpegBin();
  if (!path.isAbsolute(bin)) return null;
  const dir = path.dirname(bin);
  // yt-dlp ищет в --ffmpeg-location оба бинаря
  if (!fs.existsSync(path.join(dir, "ffprobe"))) return null;
  return dir;
}

/** Описание найденного JS-рантайма для yt-dlp. */
export type JsRuntime = { name: string; bin: string };

/**
 * Находит JS-рантайм для yt-dlp (--js-runtimes).
 *
 * Порядок поиска:
 *   1. DENO_PATH / JS_RUNTIME_PATH env
 *   2. resources/bin/deno (sidecar, dev и prod)
 *   3. deno / node / bun в PATH (через which)
 *
 * Возвращает { name, bin } или null.
 */
export function jsRuntimeBin(): JsRuntime | null {
  // 1. Явное переопределение
  const denoEnv = process.env.DENO_PATH;
  if (denoEnv && fs.existsSync(denoEnv)) return { name: "deno", bin: denoEnv };

  const jsEnv = process.env.JS_RUNTIME_PATH;
  if (jsEnv && fs.existsSync(jsEnv)) {
    const name = path.basename(jsEnv);
    return { name, bin: jsEnv };
  }

  // 2. Sidecar deno в resources/bin/
  const denoDev = devBinPath("deno");
  if (denoDev) return { name: "deno", bin: denoDev };

  const denoProd = prodBinPath("deno");
  if (denoProd) return { name: "deno", bin: denoProd };

  // 3. Ищем в PATH: deno → node → bun
  for (const runtime of ["deno", "node", "bun"]) {
    try {
      const found = execFileSync("which", [runtime], {
        encoding: "utf8",
        timeout: 5000,
      }).trim();
      if (found && fs.existsSync(found)) return { name: runtime, bin: found };
    } catch {
      // не найден, пробуем следующий
    }
  }

  return null;
}

/** Директория загрузок по умолчанию: ~/Downloads. */
export function defaultDownloadsDir(): string {
  return path.join(os.homedir(), "Downloads");
}
