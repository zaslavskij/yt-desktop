/** Чистая логика выбора форматов yt-dlp (порт из yt-downloader). */

export const VIDEO_QUALITIES = ['best', '1080p', '720p'] as const
export type VideoQuality = (typeof VIDEO_QUALITIES)[number]

export const AUDIO_QUALITIES = ['high', 'low'] as const
export type AudioQuality = (typeof AUDIO_QUALITIES)[number]

export type ProbeResult = {
  title: string
  duration: number | null
  maxHeight: number | null
  hasVideo: boolean
  hasAudio: boolean
  videoOptions: VideoQuality[]
  audioOptions: AudioQuality[]
}

type RawFormat = {
  format_id?: string
  vcodec?: string | null
  acodec?: string | null
  height?: number | null
  protocol?: string | null
  format_note?: string | null
  ext?: string | null
}

type RawInfo = {
  title?: string | null
  duration?: number | null
  formats?: RawFormat[] | null
}

function isStoryboard(f: RawFormat): boolean {
  return f.protocol === 'mhtml' || f.vcodec === 'images' || f.format_note === 'storyboard'
}

export function summarizeFormats(info: unknown): ProbeResult {
  const raw = (info ?? {}) as RawInfo
  const formats = Array.isArray(raw.formats) ? raw.formats.filter((f) => f && !isStoryboard(f)) : []
  const videoFormats = formats.filter((f) => typeof f.vcodec === 'string' && f.vcodec !== 'none')
  const audioFormats = formats.filter((f) => typeof f.acodec === 'string' && f.acodec !== 'none')

  const heights = videoFormats.map((f) => (typeof f.height === 'number' && f.height > 0 ? f.height : 0))
  const maxHeight = heights.length > 0 ? Math.max(...heights) : null
  const hasVideo = videoFormats.length > 0
  const hasAudio = audioFormats.length > 0

  const videoOptions: VideoQuality[] = []
  if (hasVideo) videoOptions.push('best')
  if (maxHeight !== null && maxHeight >= 1080) videoOptions.push('1080p')
  if (maxHeight !== null && maxHeight >= 720) videoOptions.push('720p')

  return {
    title: typeof raw.title === 'string' ? raw.title : '',
    duration: typeof raw.duration === 'number' ? raw.duration : null,
    maxHeight,
    hasVideo,
    hasAudio,
    videoOptions,
    audioOptions: hasAudio ? [...AUDIO_QUALITIES] : [],
  }
}

const VIDEO_HEIGHT_CAP: Record<VideoQuality, number | null> = {
  best: null,
  '1080p': 1080,
  '720p': 720,
}

export function videoFormatSelector(quality: VideoQuality): string {
  const cap = VIDEO_HEIGHT_CAP[quality]
  const h = cap === null ? '' : `[height<=${cap}]`
  return [
    `bestvideo${h}[ext=mp4]+bestaudio[ext=m4a]`,
    `bestvideo${h}+bestaudio[ext=m4a]`,
    `bestvideo${h}[ext=mp4]+bestaudio`,
    `bestvideo${h}+bestaudio`,
    `best${h}`,
    'best',
  ].join('/')
}

export type DownloadRequest = {
  url: string
  outputTemplate: string
  audioOnly: boolean
  videoQuality: VideoQuality
  audioQuality: AudioQuality
}

export function buildYtdlpArgs(
  req: DownloadRequest,
  ffmpegLocation?: string | null,
  jsRuntime?: { name: string; bin: string } | null,
): string[] {
  const ffmpegArgs = ffmpegLocation ? ['--ffmpeg-location', ffmpegLocation] : []
  const jsArgs = jsRuntime ? ['--js-runtimes', `${jsRuntime.name}:${jsRuntime.bin}`] : []
  const mediaArgs = req.audioOnly
    ? [
        req.url,
        '--format',
        'bestaudio/best',
        '--extract-audio',
        '--audio-format',
        'mp3',
        '--audio-quality',
        req.audioQuality === 'high' ? '0' : '9',
      ]
    : [req.url, '--format', videoFormatSelector(req.videoQuality)]
  return [...ffmpegArgs, ...jsArgs, ...mediaArgs, '--output', req.outputTemplate, '--no-playlist', '--newline']
}