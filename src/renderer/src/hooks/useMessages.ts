/**
 * Каталог сообщений текущего языка (реактивно к settings.language).
 * messages() возвращает стабильный объект каталога — ссылка меняется
 * только при смене языка, поэтому zustand-селектор не вызывает лишних
 * перерисовок.
 */
import { messages, type Messages } from "@shared/i18n";
import { useSettingsStore } from "@/stores/settings";

export function useMessages(): Messages {
  return useSettingsStore((s) => messages(s.language));
}
