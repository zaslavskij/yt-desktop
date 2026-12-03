import { Component, type ReactNode } from "react";
import { messages } from "@shared/i18n";
import { useSettingsStore } from "@/stores/settings";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Страховка от белого экрана: ошибки рендера показываются сообщением
 * с кнопкой перезагрузки, а не пустым окном.
 */
export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      // Язык читаем из store напрямую (хуки недоступны в class-компоненте):
      // экран ошибки — терминальное состояние, реактивность не нужна
      const m = messages(useSettingsStore.getState().language);
      return (
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <p className="text-ink-2 text-sm">{m.errorBoundary.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-accent hover:bg-accent-hover inline-flex h-[42px] cursor-pointer items-center rounded-lg px-4 text-sm font-medium text-white transition-colors"
          >
            {m.errorBoundary.reload}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
