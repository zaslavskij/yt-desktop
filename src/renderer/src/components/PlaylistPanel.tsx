import type { PlaylistProbeResult } from "@shared/types";
import { formatDuration } from "@/lib/format";
import { useMessages } from "@/hooks/useMessages";

interface PlaylistPanelProps {
  playlist: PlaylistProbeResult;
  /** Выбранные id элементов. */
  selected: Set<string>;
  /** Ролики уже есть в задачах (дедуп) — выключены и помечены. */
  duplicates: Set<string>;
  disabled: boolean;
  /** Показывает объяснение, почему управление заблокировано. */
  disabledToast: () => void;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
}

/**
 * Панель плейлиста: заголовок с превью и состав с чекбоксами.
 * Все элементы выбраны по умолчанию; «Уже добавлен» — дедуп по URL
 * с уже существующими задачами (выключены, в очередь не попадут).
 */
export function PlaylistPanel({
  playlist,
  selected,
  duplicates,
  disabled,
  disabledToast,
  onToggle,
  onSelectAll,
  onSelectNone,
}: PlaylistPanelProps) {
  const m = useMessages();
  const { entries, totalDuration } = playlist;

  return (
    <fieldset
      aria-label={playlist.title || m.playlist.modePlaylist}
      aria-disabled={disabled || undefined}
      className={`flex flex-col gap-3 ${disabled ? "opacity-60" : ""}`}
    >
      {/* Заголовок: превью + название + сводка */}
      <div className="flex items-start gap-3">
        {playlist.thumbnailUrl && (
          <img
            key={playlist.thumbnailUrl}
            src={playlist.thumbnailUrl}
            alt=""
            className="h-auto w-28 shrink-0 rounded-lg"
            onError={(e) => {
              // битую картинку прячем — сломанная иконка выглядит хуже пустоты
              e.currentTarget.style.display = "none";
            }}
          />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-ink truncate text-sm font-semibold">
            {playlist.title || m.playlist.modePlaylist}
          </p>
          <p className="text-ink-3 text-sm">
            {entries.length}
            {totalDuration !== null && ` · ${formatDuration(totalDuration)}`}
          </p>
        </div>
      </div>

      {/* Панель выбора */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (disabled) {
              disabledToast();
              return;
            }
            onSelectAll();
          }}
          className="text-accent hover:text-accent-hover cursor-pointer text-sm underline-offset-2 hover:underline"
        >
          {m.playlist.selectAll}
        </button>
        <button
          type="button"
          onClick={() => {
            if (disabled) {
              disabledToast();
              return;
            }
            onSelectNone();
          }}
          className="text-accent hover:text-accent-hover cursor-pointer text-sm underline-offset-2 hover:underline"
        >
          {m.playlist.selectNone}
        </button>
        <span className="text-ink-3 ml-auto text-sm">
          {m.playlist.selectedOf(selected.size, entries.length)}
        </span>
      </div>

      {/* Состав: скроллируемый список с чекбоксами */}
      <div
        role="group"
        aria-label={m.playlist.entriesLabel}
        className="border-line divide-line max-h-64 divide-y overflow-y-auto rounded-lg border"
      >
        {entries.map((entry, i) => {
          const isDuplicate = duplicates.has(entry.url);
          return (
            <label
              key={entry.id}
              className={`hover:bg-surface-2 flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${
                isDuplicate ? "opacity-60" : "cursor-pointer"
              }`}
              onClick={(e) => {
                if (disabled || isDuplicate) {
                  e.preventDefault();
                  disabledToast();
                }
              }}
            >
              <input
                type="checkbox"
                checked={selected.has(entry.id)}
                disabled={disabled || isDuplicate}
                onChange={() => onToggle(entry.id)}
                className="border-line-strong accent-accent h-4 w-4 shrink-0"
              />
              <span className="text-ink-4 w-6 shrink-0 text-right text-xs tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="text-ink truncate">{entry.title}</span>
              {isDuplicate && (
                <span className="bg-surface-3 text-ink-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium">
                  {m.playlist.alreadyAdded}
                </span>
              )}
              {entry.duration !== null && (
                <span className="text-ink-3 ml-auto shrink-0 text-xs tabular-nums">
                  {formatDuration(entry.duration)}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
