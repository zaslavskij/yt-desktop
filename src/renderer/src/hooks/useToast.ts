import { useCallback, useState } from "react";

/**
 * Тост с авто-скрытием. Возвращает текущее сообщение и показывающую функцию.
 * Таймер авто-скрытия живёт в Toast (пауза при наведении/фокусе) — здесь
 * только состояние.
 *
 * showToast/hideToast — стабильные ссылки (useCallback): они входят в deps
 * эффектов (preflight-проверка в CookiesSelect), и нестабильные колбэки
 * перезапускали эффект после каждого рендера — тост «вставал по кругу»
 * (авто-скрытие → рендер → повторная проверка → тост снова).
 */
export function useToast() {
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => setToast(msg), []);
  const hideToast = useCallback(() => setToast(null), []);

  return { toast, showToast, hideToast };
}
