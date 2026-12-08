import type { ReactNode } from "react";
import { formatBytes } from "@/lib/format";
import { useMessages } from "@/hooks/useMessages";

export type QualityOption<T extends string> = {
  value: T;
  label: string;
  /** Подпись после метки: разрешение «1920×1080» и т.п. */
  hint?: string;
  sizeBytes?: number | null;
};

interface QualityOptionListProps<T extends string> {
  legend: string;
  name: string;
  options: QualityOption<T>[];
  selected: T;
  disabled: boolean;
  /** Показывает объяснение, почему управление заблокировано. */
  disabledToast: () => void;
  onSelect: (value: T) => void;
}

/**
 * Список радио-опций качества (видео/аудио) с оценкой размера.
 * Визуально заблокирован до готовности пробы, но кликабельен (Toast).
 */
export function QualityOptionList<T extends string>({
  legend,
  name,
  options,
  selected,
  disabled,
  disabledToast,
  onSelect,
}: QualityOptionListProps<T>): ReactNode {
  const m = useMessages();
  const optionClass = (isSelected: boolean) => {
    if (disabled)
      return "cursor-not-allowed border-line bg-surface-2 text-ink-4";
    return `cursor-pointer border-line hover:border-accent/40 hover:bg-accent/10 ${isSelected ? "border-accent bg-accent/15" : ""}`;
  };

  return (
    <fieldset
      aria-disabled={disabled || undefined}
      className={`flex flex-col gap-1 ${disabled ? "opacity-60" : ""}`}
    >
      <legend
        className={`text-ink-2 text-sm font-medium ${disabled ? "cursor-not-allowed" : ""}`}
      >
        {legend}
      </legend>
      <div className="flex flex-col gap-2">
        {options.map((opt) => (
          <label
            key={opt.value}
            onClick={(e) => {
              if (disabled) {
                e.preventDefault();
                disabledToast();
              }
            }}
            className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm transition-all ${optionClass(selected === opt.value)}`}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={selected === opt.value}
              onChange={() => onSelect(opt.value)}
              disabled={disabled}
              className="border-line-strong accent-accent h-4 w-4"
            />
            <span>{opt.label}</span>
            {opt.hint && <span className="text-ink-3">· {opt.hint}</span>}
            {opt.sizeBytes != null && (
              <span className="text-ink-2 ml-auto text-sm font-medium">
                ~{formatBytes(opt.sizeBytes, m)}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
