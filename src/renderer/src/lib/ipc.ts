/**
 * Типизированный клиент IPC для renderer.
 * Использует window.api (exposed через contextBridge в preload).
 */

declare global {
  interface Window {
    api: import("../../../preload/index").AppAPI;
  }
}

export const ipc = window.api;
