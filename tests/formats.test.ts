import { describe, it, expect } from 'vitest'
import { summarizeFormats, buildYtdlpArgs, videoFormatSelector } from '../src/main/downloader/formats'

describe('summarizeFormats', () => {
  it('разбирает фикстуру с лестницей разрешений', () => {
    const info = {
      title: 'Test Video',
      duration: 120,
      formats: [
        { format_id: '401', vcodec: 'vp09', acodec: 'none', height: 2160, protocol: 'https' },
        { format_id: '137', vcodec: 'avc1', acodec: 'none', height: 1080, protocol: 'https' },
        { format_id: '136', vcodec: 'avc1', acodec: 'none', height: 720, protocol: 'https' },
        { format_id: '140', vcodec: 'none', acodec: 'mp4a', protocol: 'https' },
        { format_id: 'sb0', vcodec: 'images', acodec: 'none', protocol: 'mhtml' },
      ],
    }
    const result = summarizeFormats(info)
    expect(result.title).toBe('Test Video')
    expect(result.maxHeight).toBe(2160)
    expect(result.videoOptions).toEqual(['best', '1080p', '720p'])
    expect(result.audioOptions).toEqual(['high', 'low'])
  })

  it('только аудио — нет видео-опций', () => {
    const info = {
      title: 'Audio Only',
      duration: 180,
      formats: [{ format_id: '140', vcodec: 'none', acodec: 'mp4a', protocol: 'https' }],
    }
    const result = summarizeFormats(info)
    expect(result.videoOptions).toEqual([])
    expect(result.audioOptions).toEqual(['high', 'low'])
  })

  it('null/undefined → пустой результат', () => {
    const result = summarizeFormats(null)
    expect(result.title).toBe('')
    expect(result.videoOptions).toEqual([])
  })
})

describe('videoFormatSelector', () => {
  it('best — без ограничения высоты', () => {
    const sel = videoFormatSelector('best')
    expect(sel).toContain('bestvideo[ext=mp4]+bestaudio[ext=m4a]')
    expect(sel).toContain('/best')
  })

  it('720p — с height<=720', () => {
    const sel = videoFormatSelector('720p')
    expect(sel).toContain('[height<=720]')
  })
})

describe('buildYtdlpArgs', () => {
  it('собирает аргументы для видео', () => {
    const args = buildYtdlpArgs({
      url: 'https://example.com', outputTemplate: '/tmp/%(ext)s',
      audioOnly: false, videoQuality: 'best', audioQuality: 'high',
    })
    expect(args).toContain('--format')
    expect(args).toContain('--no-playlist')
    expect(args).toContain('--newline')
    expect(args).not.toContain('--extract-audio')
  })

  it('собирает аргументы для аудио', () => {
    const args = buildYtdlpArgs({
      url: 'https://example.com', outputTemplate: '/tmp/%(ext)s',
      audioOnly: true, videoQuality: 'best', audioQuality: 'low',
    })
    expect(args).toContain('--extract-audio')
    expect(args).toContain('--audio-format')
    expect(args).toContain('mp3')
    expect(args).toContain('9')
  })

  it('передаёт --ffmpeg-location', () => {
    const args = buildYtdlpArgs({
      url: 'https://example.com', outputTemplate: '/tmp/%(ext)s',
      audioOnly: false, videoQuality: 'best', audioQuality: 'high',
    }, '/usr/local/bin')
    expect(args).toContain('--ffmpeg-location')
    expect(args).toContain('/usr/local/bin')
  })

  it('передаёт --js-runtimes', () => {
    const args = buildYtdlpArgs({
      url: 'https://example.com', outputTemplate: '/tmp/%(ext)s',
      audioOnly: false, videoQuality: 'best', audioQuality: 'high',
    }, null, { name: 'deno', bin: '/opt/homebrew/bin/deno' })
    expect(args).toContain('--js-runtimes')
    expect(args).toContain('deno:/opt/homebrew/bin/deno')
  })

  it('не передаёт --js-runtimes если null', () => {
    const args = buildYtdlpArgs({
      url: 'https://example.com', outputTemplate: '/tmp/%(ext)s',
      audioOnly: false, videoQuality: 'best', audioQuality: 'high',
    }, null, null)
    expect(args).not.toContain('--js-runtimes')
  })

  it('передаёт и --ffmpeg-location, и --js-runtimes вместе', () => {
    const args = buildYtdlpArgs({
      url: 'https://example.com', outputTemplate: '/tmp/%(ext)s',
      audioOnly: false, videoQuality: 'best', audioQuality: 'high',
    }, '/resources/bin', { name: 'deno', bin: '/resources/bin/deno' })
    expect(args).toContain('--ffmpeg-location')
    expect(args).toContain('/resources/bin')
    expect(args).toContain('--js-runtimes')
    expect(args).toContain('deno:/resources/bin/deno')
  })
})