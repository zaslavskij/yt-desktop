import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMessages } from "@/hooks/useMessages";

interface ContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  /** Вернуть фокус в поле ввода (Escape / Tab). */
  returnFocus?: () => void;
  onPaste: () => void;
  onClear: () => void;
}

/**
 * Контекстное меню поля ссылки («Вставить» / «Очистить»).
 * ARIA-паттерн menu: фокус на пунктах, навигация стрелками, Escape/Tab —
 * закрыть с возвратом фокуса в поле. Закрывается по клику (bubble-фаза!).
 */
export function ContextMenu({
  x,
  y,
  onClose,
  returnFocus,
  onPaste,
  onClear,
}: ContextMenuProps) {
  const m = useMessages();
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState({ left: x, top: y });

  // Позиция в границах окна: меню не должно уезжать за край
  useLayoutEffect(() => {
    const rect = menuRef.current?.getBoundingClientRect();
    const w = rect?.width ?? 140;
    const h = rect?.height ?? 72;
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - w - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - h - 8)),
    });
  }, [x, y]);

  // Фокус на активном пункте (клавиатурная навигация)
  useEffect(() => {
    itemRefs.current[active]?.focus();
  }, [active]);

  useEffect(() => {
    // ВАЖНО: слушатель в bubble-фазе (без capture) — иначе onClick пунктов
    // не сработает (меню удаляется из DOM до обработки клика).
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        returnFocus?.();
      }
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, returnFocus]);

  // Навигация по пунктам: стрелки / Home / End; Tab — закрыть с возвратом
  const handleKeyDown = (e: React.KeyboardEvent) => {
    let next: number | null = null;
    if (e.key === "ArrowDown") next = (active + 1) % 2;
    else if (e.key === "ArrowUp") next = (active + 1) % 2;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 1;
    else if (e.key === "Tab") {
      e.preventDefault();
      onClose();
      returnFocus?.();
      return;
    }
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={m.contextMenu.label}
      onKeyDown={handleKeyDown}
      className="border-line bg-surface fixed z-50 min-w-[140px] rounded-lg border py-1 shadow-lg"
      style={{ left: pos.left, top: pos.top }}
    >
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        ref={(el) => {
          itemRefs.current[0] = el;
        }}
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
          aria-hidden="true"
        >
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
        </svg>
        {m.contextMenu.paste}
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        ref={(el) => {
          itemRefs.current[1] = el;
        }}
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
          aria-hidden="true"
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
