import { useEffect, useState, useRef } from 'react'
import type { ProbeResult, VideoQuality, AudioQuality } from '@shared/types'
import { VIDEO_QUALITIES, AUDIO_QUALITIES } from '@shared/types'
import { ipc, formatDuration } from '@/lib/ipc'
import { useSettingsStore } from '@/stores/settings'
import Input from './ui/Input'
import Button from './ui/Button'

type ProbeState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: ProbeResult }
  | { status: 'failed' }

const VIDEO_LABELS: Record<VideoQuality, string> = { best: 'Лучшее', '1080p': '1080p', '720p': '720p' }
const AUDIO_LABELS: Record<AudioQuality, string> = { high: 'Высокое', low: 'Низкое' }

interface DownloadFormProps {
  onSubmit: (url: string, audioOnly: boolean, videoQuality: VideoQuality, audioQuality: AudioQuality) => Promise<void>
}

export default function DownloadForm({ onSubmit }: DownloadFormProps) {
  const settings = useSettingsStore()
  const [url, setUrl] = useState('')
  const [audioOnly, setAudioOnly] = useState(false)
  const [videoQuality, setVideoQuality] = useState<VideoQuality>('best')
  const [audioQuality, setAudioQuality] = useState<AudioQuality>('high')
  const [probe, setProbe] = useState<ProbeState>({ status: 'idle' })
  const [submitting, setSubmitting] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => { settings.load() }, [])
  useEffect(() => { setAudioOnly(settings.audioOnly) }, [settings.audioOnly])

  // Проба метаданных (debounce 600 мс)
  useEffect(() => {
    if (!url || !/^https?:\/\//.test(url)) { setProbe({ status: 'idle' }); return }
    setProbe({ status: 'loading' })
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const timer = setTimeout(async () => {
      try {
        const data = await ipc.jobs.probe(url)
        if (!controller.signal.aborted) setProbe({ status: 'ready', data })
      } catch {
        if (!controller.signal.aborted) setProbe({ status: 'failed' })
      }
    }, 600)
    return () => { clearTimeout(timer); controller.abort() }
  }, [url])

  // Коррекция audioOnly под доступные форматы
  useEffect(() => {
    if (probe.status !== 'ready') return
    const { videoOptions, audioOptions } = probe.data
    if (videoOptions.length === 0 && audioOptions.length > 0 && !audioOnly) setAudioOnly(true)
    if (audioOptions.length === 0 && videoOptions.length > 0 && audioOnly) setAudioOnly(false)
    if (!audioOnly && videoOptions.length > 0 && !videoOptions.includes(videoQuality)) setVideoQuality(videoOptions[0])
  }, [probe, audioOnly, videoQuality])

  const videoOpts: VideoQuality[] = probe.status === 'ready' ? probe.data.videoOptions : [...VIDEO_QUALITIES]
  const audioOpts: AudioQuality[] = probe.status === 'ready' ? probe.data.audioOptions : [...AUDIO_QUALITIES]
  const disabled = probe.status === 'loading' || submitting
  const noFormats = probe.status === 'ready' && videoOpts.length === 0 && audioOpts.length === 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!url) return
    setSubmitting(true)
    try { await onSubmit(url, audioOnly, videoQuality, audioQuality); setUrl('') }
    finally { setSubmitting(false) }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input id="url" label="Ссылка на видео" placeholder="https://youtube.com/watch?v=..."
        value={url} onChange={(e) => setUrl(e.target.value)} />

      {probe.status === 'loading' && <p className="text-xs text-gray-400">Анализ ссылки…</p>}
      {probe.status === 'ready' && probe.data.title && (
        <p className="text-xs text-gray-500">
          <span className="font-medium text-gray-700">{probe.data.title}</span>
          {probe.data.duration !== null && ` · ${formatDuration(probe.data.duration)}`}
        </p>
      )}
      {(probe.status === 'failed' || noFormats) && (
        <p className="text-xs text-amber-600">Не удалось получить метаданные</p>
      )}

      {audioOpts.length > 0 && (
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={audioOnly} onChange={(e) => setAudioOnly(e.target.checked)}
            disabled={disabled} className="h-4 w-4 rounded border-gray-300" />
          Только аудио (MP3)
        </label>
      )}

      {!audioOnly && videoOpts.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700">Качество видео</legend>
          {videoOpts.map((q) => (
            <label key={q} className="flex items-center gap-2 text-sm text-gray-600">
              <input type="radio" name="vq" value={q} checked={videoQuality === q}
                onChange={() => setVideoQuality(q)} disabled={disabled} className="h-4 w-4 border-gray-300" />
              {VIDEO_LABELS[q]}
            </label>
          ))}
        </fieldset>
      )}

      {audioOnly && audioOpts.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700">Качество аудио</legend>
          {audioOpts.map((q) => (
            <label key={q} className="flex items-center gap-2 text-sm text-gray-600">
              <input type="radio" name="aq" value={q} checked={audioQuality === q}
                onChange={() => setAudioQuality(q)} disabled={disabled} className="h-4 w-4 border-gray-300" />
              {AUDIO_LABELS[q]}
            </label>
          ))}
        </fieldset>
      )}

      <Button type="submit" loading={submitting}>Скачать</Button>
    </form>
  )
}