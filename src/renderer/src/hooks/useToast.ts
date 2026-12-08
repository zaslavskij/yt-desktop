import { useState } from "react";

/**
 * Тост с авто-скрытием. Возвращает текущее сообщение и показывающую функцию.
 * Таймер авто-скрытия живёт в Toast (пауза при наведении/фокусе) — здесь
 * только состояние.
 */
export function useToast() {
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => setToast(msg);
  const hideToast = () => setToast(null);

  return { toast, showToast, hideToast };
}
