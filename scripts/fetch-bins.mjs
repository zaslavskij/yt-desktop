#!/usr/bin/env node
/**
 * Скачивает sidecar-бинари в resources/bin/:
 *   yt-dlp, ffmpeg, ffprobe, deno (universal).
 *
 * Использование:
 *   node scripts/fetch-bins.mjs
 *   node scripts/fetch-bins.mjs --only yt-dlp
 *   node scripts/fetch-bins.mjs --only ffmpeg
 *   node scripts/fetch-bins.mjs --only ffprobe
 *   node scripts/fetch-bins.mjs --only deno
 *
 * Требования: macOS, Node 18+, Xcode CLT (для lipo при сборке deno).
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { execSync } from "node:child_process";
import os from "node:os";

const BIN_DIR = path.join(import.meta.dirname, "..", "resources", "bin");
const only = process.argv.includes("--only")
  ? process.argv[process.argv.indexOf("--only") + 1]
  : null;

fs.mkdirSync(BIN_DIR, { recursive: true });

async function download(url, dest, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    console.log(
      `  Скачиваю: ${url}${attempt > 1 ? ` (попытка ${attempt}/${retries})` : ""}`,
    );
    const res = await fetch(url);
    if (res.status === 429) {
      const delay = attempt * 15; // 15s, 30s, 45s
      console.warn(`  Rate-limited (429). Ожидание ${delay}с...`);
      await new Promise((r) => setTimeout(r, delay * 1000));
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} для ${url}`);
    const file = fs.createWriteStream(dest, { mode: 0o755 });
    await pipeline(Readable.fromWeb(res.body), file);
    console.log(`  Сохранено: ${dest}`);
    return;
  }
  throw new Error(`Превышено количество попыток (${retries}) для ${url}`);
}

function unzip(zipPath, destDir) {
  execSync(`unzip -o "${zipPath}" -d "${destDir}"`, { stdio: "inherit" });
  fs.unlinkSync(zipPath);
}

/* ---- yt-dlp ---- */

async function fetchYtdlp() {
  console.log("\n[yt-dlp]");
  const url =
    "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos";
  await download(url, path.join(BIN_DIR, "yt-dlp"));
}

/**
 * Парсит evermeet.cx для получения последней стабильной версии ffmpeg/ffprobe.
 * Страница содержит ссылки вида href="ffmpeg-9.0.2.zip".
 */
async function latestEvermeetVersion(tool) {
  const res = await fetch(`https://evermeet.cx/${tool}/`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const match = html.match(
    new RegExp(`href="${tool}-(\\d+\\.\\d+\\.\\d+)\\.zip"`),
  );
  if (!match) throw new Error(`Не удалось найти версию ${tool}`);
  return match[1];
}

/**
 * Парсит ffmpeg.martin-riedl.de для получения последней сборки для macOS arm64.
 * Страница содержит ссылки вида /download/macos/arm64/<id>/ffmpeg.zip.
 */
async function latestMartinRiedlUrl(tool) {
  const res = await fetch("https://ffmpeg.martin-riedl.de/");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const match = html.match(
    new RegExp(`href="(/download/macos/arm64/[^"]+/${tool}\\.zip)"`),
  );
  if (!match) throw new Error(`Не удалось найти ${tool} на martin-riedl.de`);
  return `https://ffmpeg.martin-riedl.de${match[1]}`;
}

/**
 * Скачивает ffmpeg или ffprobe с автоматическим выбором источника.
 * Приоритет: evermeet.cx → martin-riedl.de (fallback).
 */
async function fetchMediaTool(tool) {
  console.log(`\n[${tool}]`);

  // 1. Пробуем evermeet.cx
  try {
    const version = await latestEvermeetVersion(tool);
    console.log(`  Источник: evermeet.cx, версия ${version}`);
    const zipPath = path.join(BIN_DIR, `${tool}.zip`);
    await download(
      `https://evermeet.cx/ffmpeg/${tool}-${version}.zip`,
      zipPath,
    );
    unzip(zipPath, BIN_DIR);
    console.log(`  Распаковано: ${BIN_DIR}/${tool}`);
    return;
  } catch (e) {
    console.warn(`  evermeet.cx недоступен: ${e.message}`);
  }

  // 2. Fallback: martin-riedl.de (статические сборки, macOS arm64)
  const url = await latestMartinRiedlUrl(tool);
  console.log(`  Источник: martin-riedl.de`);
  const zipPath = path.join(BIN_DIR, `${tool}.zip`);
  await download(url, zipPath);
  unzip(zipPath, BIN_DIR);
  console.log(`  Распаковано: ${BIN_DIR}/${tool}`);
}

/* ---- ffmpeg ---- */

async function fetchFfmpeg() {
  await fetchMediaTool("ffmpeg");
}

/* ---- ffprobe ---- */

async function fetchFfprobe() {
  await fetchMediaTool("ffprobe");
}

/* ---- deno (universal: arm64 + x64 → lipo) ---- */

async function fetchDeno() {
  console.log("\n[deno]");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "deno-fetch-"));
  try {
    // Скачиваем обе архитектуры
    const arm64Zip = path.join(tmpDir, "deno-arm64.zip");
    const x64Zip = path.join(tmpDir, "deno-x64.zip");

    await download(
      "https://github.com/denoland/deno/releases/latest/download/deno-aarch64-apple-darwin.zip",
      arm64Zip,
    );
    fs.mkdirSync(path.join(tmpDir, "arm64"), { recursive: true });
    unzip(arm64Zip, path.join(tmpDir, "arm64"));

    await download(
      "https://github.com/denoland/deno/releases/latest/download/deno-x86_64-apple-darwin.zip",
      x64Zip,
    );
    fs.mkdirSync(path.join(tmpDir, "x64"), { recursive: true });
    unzip(x64Zip, path.join(tmpDir, "x64"));

    // Склеиваем в universal binary
    const arm64Bin = path.join(tmpDir, "arm64", "deno");
    const x64Bin = path.join(tmpDir, "x64", "deno");
    const universalBin = path.join(BIN_DIR, "deno");
    execSync(
      `lipo -create "${arm64Bin}" "${x64Bin}" -output "${universalBin}"`,
      { stdio: "inherit" },
    );
    fs.chmodSync(universalBin, 0o755);
    console.log(`  Universal binary: ${universalBin}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/* ---- main ---- */

const tasks = {
  "yt-dlp": fetchYtdlp,
  ffmpeg: fetchFfmpeg,
  ffprobe: fetchFfprobe,
  deno: fetchDeno,
};

async function main() {
  const entries = only ? [[only, tasks[only]]] : Object.entries(tasks);
  for (const [name, fn] of entries) {
    if (!fn) {
      console.error(
        `Неизвестный бинарь: ${name}. Доступные: ${Object.keys(tasks).join(", ")}`,
      );
      process.exitCode = 1;
      continue;
    }
    try {
      await fn();
    } catch (e) {
      console.error(`Ошибка загрузки ${name}: ${e.message}`);
      process.exitCode = 1;
    }
  }

  console.log("\nГотово. Бинари в resources/bin/");
  for (const name of Object.keys(tasks)) {
    const p = path.join(BIN_DIR, name);
    const exists = fs.existsSync(p);
    const size = exists
      ? `(${(fs.statSync(p).size / 1024 / 1024).toFixed(1)} MB)`
      : "";
    console.log(`  ${exists ? "✓" : "✗"} ${name} ${size}`);
  }
}

main();
