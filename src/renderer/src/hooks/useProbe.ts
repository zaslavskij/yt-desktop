import { useCallback, useRef, useState } from "react";
import type { MediaProbe } from "@shared/types";
import { ipc } from "@/lib/ipc";
import { errorMessage, errorCode } from "@/lib/errors";

/** Состояние пробы метаданных URL. */
export type ProbeState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: MediaProbe }
  | { status: "failed"; error: string; code: string | null };

/**
 * Проба метаданных ссылки (видео или плейлист): запуск, сброс при смене URL.
 * forceVideo — принудительно как одиночное видео (watch?v=…&list=…).
 * Устаревшие ответы игнорируются (гонки при быстрой смене URL).
 * Коррекция формы под доступные форматы остаётся на стороне компонента.
 * run/reset — стабильные (useCallback): их можно класть в deps эффектов.
 */
export function useProbe() {
  const [probe, setProbe] = useState<ProbeState>({ status: "idle" });
  /** id последнего запроса: ответы с другим id считаются устаревшими. */
  const requestIdRef = useRef(0);

  const run = useCallback(async (url: string, forceVideo = false) => {
    const requestId = ++requestIdRef.current;
    setProbe({ status: "loading" });
    try {
      const data = await ipc.jobs.probe(url, forceVideo);
      if (requestId !== requestIdRef.current) return;
      setProbe({ status: "ready", data });
    } catch (e) {
      if (requestId !== requestIdRef.current) return;
      // code — для условных действий в UI (например, кнопка FDA при cookies_failed)
      setProbe({
        status: "failed",
        error: errorMessage(e),
        code: errorCode(e),
      });
    }
  }, []);

  /** Сбрасывает пробу и инвалидирует незавершённые запросы (смена URL). */
  const reset = useCallback(() => {
    requestIdRef.current += 1;
    setProbe({ status: "idle" });
  }, []);

  return { probe, run, reset };
}
