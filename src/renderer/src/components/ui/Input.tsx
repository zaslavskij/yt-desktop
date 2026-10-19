import { forwardRef, useState, useRef, useImperativeHandle } from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, id, onChange, value, defaultValue, ...props }, ref) => {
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
          <label htmlFor={id} className="text-sm font-medium text-gray-700">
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
            className={`w-full rounded-lg border px-4 py-2.5 text-sm transition outline-none focus:ring-2 ${!isEmpty ? "pr-9" : ""} ${
              error
                ? "border-red-400 focus:ring-red-200"
                : "border-gray-300 focus:border-blue-400 focus:ring-blue-200"
            } ${props.className ?? ""}`}
          />
          {!isEmpty && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Очистить"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-gray-500 transition-colors hover:text-gray-700"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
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
        {error && <p className="mt-0.5 text-sm text-red-600">{error}</p>}
      </div>
    );
  },
);
Input.displayName = "Input";
export default Input;
