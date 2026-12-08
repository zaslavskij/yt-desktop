import { forwardRef, useState, useRef, useImperativeHandle } from "react";
import { useMessages } from "@/hooks/useMessages";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, id, onChange, value, defaultValue, ...props }, ref) => {
    const m = useMessages();
    const [internalValue, setInternalValue] = useState(defaultValue ?? "");
    const inputRef = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => inputRef.current!);

    const currentValue = value !== undefined ? value : internalValue;
    const isEmpty = String(currentValue).length === 0;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (value === undefined) setInternalValue(e.target.value);
      onChange?.(e);
    };

    const handleClear = () => {
      const nativeInput = inputRef.current!;
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      )!.set!;
      setter.call(nativeInput, "");
      nativeInput.dispatchEvent(new Event("input", { bubbles: true }));
      if (value === undefined) setInternalValue("");
      inputRef.current?.focus();
    };

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={id} className="text-ink-2 text-sm font-medium">
            {label}
          </label>
        )}
        <div className="relative">
          <input
            ref={inputRef}
            id={id}
            {...props}
            value={currentValue}
            onChange={handleChange}
            aria-invalid={error ? true : undefined}
            aria-describedby={error && id ? `${id}-error` : undefined}
            className={`bg-surface-2 text-ink placeholder:text-ink-4 w-full rounded-lg border px-4 py-2.5 text-sm transition outline-none focus:ring-2 ${!isEmpty ? "pr-10" : ""} ${
              error
                ? "border-danger/60 focus:ring-danger/20"
                : "border-line-strong focus:border-accent focus:ring-accent/20"
            } ${props.className ?? ""}`}
          />
          {!isEmpty && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={m.input.clear}
              className="text-ink-3 hover:text-ink absolute top-1/2 right-1 -translate-y-1/2 cursor-pointer rounded-md p-1.5 transition-colors"
            >
              <svg
                width="16"
                height="16"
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
          )}
        </div>
        {error && (
          <p
            id={id ? `${id}-error` : undefined}
            className="text-danger mt-1 text-sm"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";
export default Input;
