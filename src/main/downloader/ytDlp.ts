/**
 * Адаптер запуска yt-dlp (инфраструктурный слой).
 * Централизует spawn, сбор stdout и хвост stderr для всех фаз
 * (заголовок, загрузка, проба метаданных).
 */
import { spawn, type ChildProcess } from "child_process";

const STDERR_TAIL_BYTES = 8192;

export type RunResult = {
  code: number | null;
  stdout: string;
  /** Последние строки stderr (для сообщений об ошибках). */
  stderrTail: string;
};

export type RunHandlers = {
  /** Вызывается сразу после spawn — например, чтобы сохранить proc для kill. */
  onSpawn?: (proc: ChildProcess) => void;
  /** Построчный разбор stdout (учитывает \r как перевод строки). */
  onStdoutLine?: (line: string) => void;
};

/** Последние непустые строки текста, склеенные через « | ». */
export function tailLines(text: string, max = 3): string {
  return text
    .trim()
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-max)
    .join(" | ");
}

/** Запускает yt-dlp с данными аргументами и дожидается завершения. */
export function runYtDlp(
  bin: string,
  args: string[],
  handlers: RunHandlers = {},
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    handlers.onSpawn?.(proc);

    let stdout = "";
    let lineBuf = "";
    let stderr = "";

    proc.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk;
      if (handlers.onStdoutLine) {
        lineBuf += chunk.toString().replace(/\r/g, "\n");
        const lines = lineBuf.split("\n");
        lineBuf = lines.pop()!;
        for (const line of lines) handlers.onStdoutLine(line);
      }
    });
    proc.stderr?.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk).slice(-STDERR_TAIL_BYTES);
    });

    proc.on("close", (code) => {
      resolve({ code, stdout, stderrTail: tailLines(stderr) });
    });
    proc.on("error", (e) => reject(e));
  });
}
