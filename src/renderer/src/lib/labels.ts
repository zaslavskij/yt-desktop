/**
 * Человекочитаемые подписи (русский): коды ошибок и уровни качества.
 * Record<ErrorCode, …> — компилятор потребует подпись при новом коде.
 */
import type { AudioQuality, ErrorCode, VideoQuality } from "@shared/types";

export const ERROR_LABELS: Record<ErrorCode, string> = {
  cancelled: "Отменено",
  title_failed: "Не удалось получить название",
  download_failed: "Ошибка загрузки",
  file_missing: "Файл не найден",
  unknown: "Неизвестная ошибка",
};

export const VIDEO_QUALITY_LABELS: Record<VideoQuality, string> = {
  max: "Максимальное",
  medium: "Среднее",
  min: "Минимальное",
};

export const AUDIO_QUALITY_LABELS: Record<AudioQuality, string> = {
  high: "Высокое",
  low: "Низкое",
};
