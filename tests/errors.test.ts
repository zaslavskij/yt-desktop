/**
 * Тесты разбора ошибок IPC на стороне renderer (lib/errors).
 * Код сериализуется в префикс сообщения («code: message») — см. IpcError
 * в shared/types.ts; Electron добавляет свой служебный префикс.
 */
import { describe, it, expect } from "vitest";
import { errorCode, errorMessage } from "../src/renderer/src/lib/errors";

const electronified = (msg: string) =>
  new Error(`Error invoking remote method 'jobs:probe': Error: ${msg}`);

describe("errorMessage", () => {
  it("убирает префиксы Electron и кода", () => {
    expect(errorMessage(electronified("probe_failed: Нет доступа"))).toBe(
      "Нет доступа",
    );
  });

  it("сообщение без кода возвращается как есть", () => {
    expect(errorMessage(electronified("Просто ошибка"))).toBe("Просто ошибка");
  });

  it("принимает не-Error значения", () => {
    expect(errorMessage("unknown: что-то пошло не так")).toBe(
      "что-то пошло не так",
    );
  });
});

describe("errorCode", () => {
  it("извлекает код из сериализованного сообщения", () => {
    expect(errorCode(electronified("probe_failed: Нет доступа"))).toBe(
      "probe_failed",
    );
  });

  it("без кода → null", () => {
    expect(errorCode(electronified("Просто ошибка"))).toBeNull();
  });
});
