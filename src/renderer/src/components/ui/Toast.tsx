import { useEffect, useState } from "react";
import { useMessages } from "@/hooks/useMessages";

interface ToastProps {
  message: string | null;
  onClose: () => void;
}

/** Авто-скрытие тоста (мс). Ошибку нужно успеть прочитать. */
const TOAST_DURATION_MS = 5000;

export default function Toast({ message, onClose }: ToastProps) {
  const m = useMessages();
  // Пауза авто-скрытия при наведении/фокусе — таймер единый, живёт здесь
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!message || paused) return;
    const timer = setTimeout(onClose, TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [message, paused, onClose]);

  if (!message) return null;

  return (
    <div
      role="alert"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="animate-fade-in bg-ink text-ink-inverse fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label={m.toast.close}
        className="text-ink-inverse/70 hover:text-ink-inverse cursor-pointer rounded-md p-0.5 transition-colors"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 4l8 8M12 4l-8 8"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}
