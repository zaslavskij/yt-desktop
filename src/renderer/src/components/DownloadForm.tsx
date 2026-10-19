import { useEffect, useState, useRef } from 'react'
import type { ProbeResult, VideoQuality, AudioQuality } from '@shared/types'
import { VIDEO_QUALITIES, AUDIO_QUALITIES } from '@shared/types'
import { ipc, formatBytes, formatDuration } from '@/lib/ipc'
import { useSettingsStore } from '@/stores/settings'
import Input from './ui/Input'
import Button from './ui/Button'
import Spinner from './ui/Spinner'

type ProbeState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: ProbeResult }
  | { status: 'failed'; error: string }

const VIDEO_LABELS: Record<VideoQuality, string> = { best: 'Лучшее', '1080p': '1080p', '720p': '720p' }
const AUDIO_LABELS: Record<AudioQuality, string> = { high: 'Высокое', low: 'Низкое' }

interface DownloadFormProps {
  onSubmit: (url: string, audioOnly: boolean, videoQuality: VideoQuality, audioQuality: AudioQuality) => Promise<void>
  onSubmitted?: () => void
}

export default function DownloadForm({ onSubmit, onSubmitted }: DownloadFormProps) {
  const settings = useSettingsStore()
  const [url, setUrl] = useState('')
  const [audioOnly, setAudioOnly] = useState(false)
  const [videoQuality, setVideoQuality] = useState<VideoQuality>('best')
  const [audioQuality, setAudioQuality] = useState<AudioQuality>('high')
  const [probe, setProbe] = useState<ProbeState>({ status: 'idle' })
  const [submitting, setSubmitting] = useState(false)
  const prevUrlRef = useRef(url)

  useEffect(() => { settings.load() }, [])
  useEffect(() => { setAudioOnly(settings.audioOnly) }, [settings.audioOnly])

  // Сброс probe при изменении URL (только после ready/failed)
  useEffect(() => {
    if (prevUrlRef.current !== url) {
      prevUrlRef.current = url
      setProbe((p) => (p.status === 'ready' || p.status === 'failed') ? { status: 'idle' } : p)
    }
  }, [url])

  // Коррекция audioOnly под доступные форматы
  useEffect(() => {
    if (probe.status !== 'ready') return
    const { videoOptions, audioOptions } = probe.data
    if (videoOptions.length === 0 && audioOptions.length > 0 && !audioOnly) setAudioOnly(true)
    if (audioOptions.length === 0 && videoOptions.length > 0 && audioOnly) setAudioOnly(false)
    if (!audioOnly && videoOptions.length > 0 && !videoOptions.includes(videoQuality)) setVideoQuality(videoOptions[0])
  }, [probe, audioOnly, videoQuality])

  const handleProbe = async () => {
    if (!url || !/^https?:\/\//.test(url)) return
    setProbe({ status: 'loading' })
    try {
      const data = await ipc.jobs.probe(url)
      setProbe({ status: 'ready', data })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Неизвестная ошибка'
      setProbe({ status: 'failed', error: msg })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!url) return
    setSubmitting(true)
    try {
      await onSubmit(url, audioOnly, videoQuality, audioQuality)
      setUrl('')
      setProbe({ status: 'idle' })
      onSubmitted?.()
    } finally {
      setSubmitting(false)
    }
  }

  const videoOpts: VideoQuality[] = probe.status === 'ready' ? probe.data.videoOptions : [...VIDEO_QUALITIES]
  const audioOpts: AudioQuality[] = probe.status === 'ready' ? probe.data.audioOptions : [...AUDIO_QUALITIES]
  const noFormats = probe.status === 'ready' && videoOpts.length === 0 && audioOpts.length === 0
  const controlsDisabled = probe.status !== 'ready' || submitting
  const cursorClass = controlsDisabled ? 'cursor-not-allowed' : ''
  const disabledInputClass = controlsDisabled ? 'opacity-60' : ''

  const radioClass = (disabled: boolean) =>
    `flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm transition-all ${
      disabled
        ? 'cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400'
        : 'cursor-pointer border-gray-200 hover:border-blue-300 hover:bg-blue-50'
    }`

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {/* Строка: Input + кнопка метаданных */}
      <div className="flex gap-2">
        <div className="flex-1">
          <Input
            id="url"
            label="Ссылка на видео"
            placeholder="https://youtube.com/watch?v=..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={handleProbe}
            disabled={!url || probe.status === 'loading'}
            className="inline-flex h-[42px] items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {probe.status === 'loading' && <Spinner size={14} className="text-gray-400" />}
            {probe.status === 'idle' && 'Получить метаданные'}
            {probe.status === 'loading' && 'Анализ…'}
            {probe.status === 'ready' && 'Обновить'}
            {probe.status === 'failed' && 'Повторить'}
          </button>
        </div>
      </div>

      {/* Статусы probe */}
      {probe.status === 'loading' && (
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <Spinner size={12} className="text-gray-400" />
          <span>Получаем метаданные…</span>
        </div>
      )}
      {probe.status === 'ready' && probe.data.title && (
        <p className="text-xs text-gray-500">
          <span className="font-medium text-gray-700">{probe.data.title}</span>
          {probe.data.duration !== null && ` · ${formatDuration(probe.data.duration)}`}
        </p>
      )}
      {probe.status === 'failed' && (
        <p className="text-xs text-red-500">Ошибка: {probe.error}</p>
      )}
      {noFormats && (
        <p className="text-xs text-amber-600">Не удалось получить метаданные</p>
      )}

      {/* Радиокнопки: Видео / Аудио (MP3) — в один ряд */}
      <fieldset className={`flex gap-4 ${disabledInputClass}`}>
        <label className={radioClass(controlsDisabled)}>
          <input type="radio" name="mediaType" value="video"
            checked={!audioOnly} onChange={() => setAudioOnly(false)}
            disabled={controlsDisabled} className="h-4 w-4 border-gray-300" />
          Видео
        </label>
        {audioOpts.length > 0 && (
          <label className={radioClass(controlsDisabled)}>
            <input type="radio" name="mediaType" value="audio"
              checked={audioOnly} onChange={() => setAudioOnly(true)}
              disabled={controlsDisabled} className="h-4 w-4 border-gray-300" />
            Аудио (MP3)
          </label>
        )}
      </fieldset>

      {/* Список качества видео — с размерами */}
      {!audioOnly && videoOpts.length > 0 && (
        <fieldset className={`flex flex-col gap-2 ${disabledInputClass}`}>
          <legend className={`text-sm font-medium text-gray-700 ${cursorClass}`}>Качество видео</legend>
          {videoOpts.map((q) => {
            const size = probe.status === 'ready' ? probe.data.videoSizes[q] : undefined
            return (
              <label key={q} className={`${radioClass(controlsDisabled)} ${videoQuality === q ? 'border-blue-400 bg-blue-50' : ''}`}>
                <input type="radio" name="vq" value={q} checked={videoQuality === q}
                  onChange={() => setVideoQuality(q)} disabled={controlsDisabled} className="h-4 w-4 border-gray-300" />
                <span>{VIDEO_LABELS[q]}</span>
                {size !== undefined && (
                  <span className="ml-auto text-xs text-gray-400">~{formatBytes(size)}</span>
                )}
              </label>
            )
          })}
        </fieldset>
      )}

      {/* Список качества аудио */}
      {audioOnly && audioOpts.length > 0 && (
        <fieldset className={`flex flex-col gap-2 ${disabledInputClass}`}>
          <legend className={`text-sm font-medium text-gray-700 ${cursorClass}`}>Качество аудио</legend>
          {audioOpts.map((q) => (
            <label key={q} className={`${radioClass(controlsDisabled)} ${audioQuality === q ? 'border-blue-400 bg-blue-50' : ''}`}>
              <input type="radio" name="aq" value={q} checked={audioQuality === q}
                onChange={() => setAudioQuality(q)} disabled={controlsDisabled} className="h-4 w-4 border-gray-300" />
              {AUDIO_LABELS[q]}
            </label>
          ))}
        </fieldset>
      )}

      {/* Кнопка скачивания */}
      <Button type="submit" loading={submitting} disabled={controlsDisabled}>Скачать</Button>
    </form>
  )
}