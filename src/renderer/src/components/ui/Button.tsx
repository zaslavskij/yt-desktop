import { useMessages } from "@/hooks/useMessages";
import Spinner from "./Spinner";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  /** Визуально заблокирована, но остаётся кликабельной (например, чтобы показать Toast с объяснением) */
  blocked?: boolean;
}

export default function Button({
  loading,
  blocked,
  children,
  ...props
}: ButtonProps) {
  const m = useMessages();
  // Заблокированная кнопка не имеет hover-состояния
  const isBlocked = loading || blocked || Boolean(props.disabled);

  return (
    <button
      {...props}
      disabled={loading || props.disabled}
      aria-disabled={isBlocked || undefined}
      className={`bg-accent-solid inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-white transition-colors ${
        isBlocked
          ? "cursor-not-allowed opacity-50"
          : "hover:bg-accent-solid-hover cursor-pointer"
      } ${props.className ?? ""}`}
    >
      {loading && <Spinner size={16} className="text-white" />}
      {loading ? m.button.loading : children}
    </button>
  );
}
