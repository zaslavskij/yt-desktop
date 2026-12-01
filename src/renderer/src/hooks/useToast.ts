import { useEffect, useRef, useState } from "react";

/**
 * Тост с авто-скрытием. Возвращает текущее сообщение и показывающую функцию.
 */
export function useToast(durationMs = 3000) {
  const [toast, setToast] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Очистка таймера при размонтировании
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const showToast = (msg: string) => {
    clearTimeout(timerRef.current);
    setToast(msg);
    timerRef.current = setTimeout(() => setToast(null), durationMs);
  };

  const hideToast = () => setToast(null);

  return { toast, showToast, hideToast };
}
