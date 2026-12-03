import { useEffect } from "react";
import { useMessages } from "@/hooks/useMessages";

interface ContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  onPaste: () => void;
  onClear: () => void;
}

/**
 * Контекстное меню поля ссылки («Вставить» / «Очистить»).
 * Закрывается по клику (bubble-фаза!) и Escape.
 */
export function ContextMenu({
  x,
  y,
  onClose,
  onPaste,
  onClear,
}: ContextMenuProps) {
  const m = useMessages();
  useEffect(() => {
    // ВАЖНО: слушатель в bubble-фазе (без capture) — иначе onClick пунктов
    // не сработает (меню удаляется из DOM до обработки клика).
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="border-line bg-surface fixed z-50 min-w-[140px] rounded-lg border py-1 shadow-lg"
      style={{ left: x, top: y }}
    >
      <button
        type="button"
        onClick={onPaste}
        className="text-ink-2 hover:bg-surface-3 flex w-full items-center gap-2 px-3 py-1.5 text-sm"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
        </svg>
        {m.contextMenu.paste}
      </button>
      <button
        type="button"
        onClick={onClear}
        className="text-ink-2 hover:bg-surface-3 flex w-full items-center gap-2 px-3 py-1.5 text-sm"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M3 6h18" />
          <path d="M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
          <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
        </svg>
        {m.contextMenu.clear}
      </button>
    </div>
  );
}
