/**
 * Согласование формы загрузки с доступными форматами (чистая логика, без React).
 * Если у ролика только аудио — форма переключается на аудио, и наоборот;
 * недоступный уровень качества заменяется первым доступным.
 */
import type { ProbeResult, VideoQuality } from "@shared/types";

export type FormSnapshot = {
  audioOnly: boolean;
  videoQuality: VideoQuality;
};

/**
 * Возвращает патч формы или null, если форма уже согласована.
 * Все правки применяются за один проход (без промежуточных ререндеров).
 */
export function reconcileFormWithProbe(
  probe: ProbeResult,
  form: FormSnapshot,
): Partial<FormSnapshot> | null {
  const { videoOptions, audioOptions } = probe;
  const patch: Partial<FormSnapshot> = {};

  if (videoOptions.length === 0 && audioOptions.length > 0 && !form.audioOnly)
    patch.audioOnly = true;
  if (audioOptions.length === 0 && videoOptions.length > 0 && form.audioOnly)
    patch.audioOnly = false;

  const audioOnly = patch.audioOnly ?? form.audioOnly;
  if (
    !audioOnly &&
    videoOptions.length > 0 &&
    !videoOptions.some((o) => o.tier === form.videoQuality)
  ) {
    patch.videoQuality = videoOptions[0].tier;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}
