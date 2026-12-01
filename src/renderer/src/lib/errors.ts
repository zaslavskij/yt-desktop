/**
 * Разбор ошибок IPC на стороне renderer.
 * Код ошибки сериализуется в префикс сообщения («code: message») —
 * см. IpcError в @shared/types; Electron добавляет свой служебный префикс
 * («Error invoking remote method '…': Error: …»).
 */
import { parseIpcErrorMessage } from "@shared/types";

const ELECTRON_PREFIX = /^Error invoking remote method '[^']+':\s*/;
const ERROR_NAME_PREFIX = /^[A-Za-z]*Error:\s*/;

/** Срезает служебные префиксы Electron и имени класса ошибки. */
function unwrap(raw: string): string {
  return raw.replace(ELECTRON_PREFIX, "").replace(ERROR_NAME_PREFIX, "");
}

/** Код ошибки IPC («probe_failed», «invalid_input», …) или null. */
export function errorCode(e: unknown): string | null {
  const raw = e instanceof Error ? e.message : String(e);
  return parseIpcErrorMessage(unwrap(raw)).code;
}

/** Человекочитаемое сообщение ошибки без служебных префиксов. */
export function errorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return parseIpcErrorMessage(unwrap(raw)).message;
}
