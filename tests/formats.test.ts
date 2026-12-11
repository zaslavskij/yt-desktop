import { describe, it, expect } from "vitest";
import {
  summarizeFormats,
  buildYtdlpArgs,
  cookiesArgs,
  remoteComponentsArgs,
  videoFormatSelector,
  pickPreviewThumbnail,
} from "../src/main/downloader/formats";

const video = (height: number, over: object = {}) => ({
  format_id: `v${height}`,
  vcodec: "avc1",
  acodec: "none",
  width: Math.round((height * 16) / 9),
  height,
  ext: "mp4",
  protocol: "https",
  ...over,
});

const audio = (over: object = {}) => ({
  format_id: "a1",
  vcodec: "none",
  acodec: "mp4a",
  protocol: "https",
  ...over,
});

describe("summarizeFormats", () => {
  it("лестница высот → уровни max/medium/min с разрешениями и размерами", () => {
    const info = {
      title: "Test Video",
      duration: 120,
      formats: [
        video(144, { filesize: 1_000_000 }),
        video(240, { filesize: 2_000_000 }),
        video(360, { filesize: 3_000_000 }),
        video(480, { filesize: 5_000_000 }),
        video(720, { filesize: 8_000_000 }),
        video(1080, { filesize: 15_000_000 }),
        audio({ filesize: 500_000 }),
        {
          format_id: "sb0",
          vcodec: "images",
          acodec: "none",
          protocol: "mhtml",
        },
      ],
    };
    const result = summarizeFormats(info);
    expect(result.title).toBe("Test Video");
    expect(result.hasVideo).toBe(true);
    expect(result.hasAudio).toBe(true);
    // лестница [144,240,360,480,720,1080]: max=1080, medium=медиана=480, min=144
    expect(result.videoOptions.map((o) => o.tier)).toEqual([
      "max",
      "medium",
      "min",
    ]);
    expect(result.videoOptions.map((o) => o.height)).toEqual([1080, 480, 144]);
    expect(result.videoOptions.map((o) => o.width)).toEqual([1920, 853, 256]);
    // размер = видео уровня + аудиодорожка (видео всегда со звуком)
    expect(result.videoOptions.map((o) => o.sizeBytes)).toEqual([
      15_000_000 + 500_000,
      5_000_000 + 500_000,
      1_000_000 + 500_000,
    ]);
    expect(result.audioOptions).toEqual(["high", "low"]);
  });

  it("дедупликация: лестница из двух высот даёт две опции", () => {
    const { videoOptions } = summarizeFormats({
      formats: [video(720), video(1080), audio()],
    });
    // medium совпал с max → остаются «Максимальное» и «Минимальное»
    expect(videoOptions.map((o) => [o.tier, o.height])).toEqual([
      ["max", 1080],
      ["min", 720],
    ]);
  });

  it("одна высота — единственная опция max", () => {
    const { videoOptions } = summarizeFormats({
      formats: [video(360), audio()],
    });
    expect(videoOptions.map((o) => [o.tier, o.height])).toEqual([["max", 360]]);
  });

  it("без аудиодорожки: размер только видео, audioSizes пусты", () => {
    const result = summarizeFormats({
      formats: [video(720, { filesize: 10_000_000 })],
    });
    expect(result.hasAudio).toBe(false);
    expect(result.audioOptions).toEqual([]);
    expect(result.audioSizes).toEqual({});
    expect(result.videoOptions[0].sizeBytes).toBe(10_000_000);
  });

  it("только аудио — нет видео-опций", () => {
    const result = summarizeFormats({
      title: "Audio Only",
      duration: 180,
      formats: [audio()],
    });
    expect(result.videoOptions).toEqual([]);
    expect(result.audioOptions).toEqual(["high", "low"]);
    expect(result.audioSizes).toEqual({ high: 5_512_500, low: 1_462_500 });
  });

  it("null/undefined → пустой результат", () => {
    for (const result of [summarizeFormats(null), summarizeFormats({})]) {
      expect(result.title).toBe("");
      expect(result.videoOptions).toEqual([]);
      expect(result.audioOptions).toEqual([]);
      expect(result.audioSizes).toEqual({});
    }
  });

  describe("previewUrl / thumbnailUrl", () => {
    const thumb = (url: string, over: object = {}) => ({ url, ...over });

    it("pickPreviewThumbnail: самое большое по площади", () => {
      expect(
        pickPreviewThumbnail([
          thumb("small.jpg", { width: 320, height: 180 }),
          thumb("big.jpg", { width: 1280, height: 720 }),
          thumb("mid.jpg", { width: 640, height: 360 }),
        ]),
      ).toBe("big.jpg");
    });

    it("pickPreviewThumbnail: без размеров — тай-брейк по preference", () => {
      expect(
        pickPreviewThumbnail([
          thumb("a.jpg", { preference: 0 }),
          thumb("b.jpg", { preference: 5 }),
        ]),
      ).toBe("b.jpg");
    });

    it("pickPreviewThumbnail: записи без url игнорируются, пусто → null", () => {
      expect(pickPreviewThumbnail([{ width: 100 }, thumb("")])).toBeNull();
      expect(pickPreviewThumbnail([])).toBeNull();
      expect(pickPreviewThumbnail(null)).toBeNull();
      expect(pickPreviewThumbnail(undefined)).toBeNull();
    });

    it("превью из thumbnails, thumbnail — фолбэк", () => {
      const result = summarizeFormats({
        thumbnail: "thumb.jpg",
        thumbnails: [
          thumb("small.jpg", { width: 320, height: 180 }),
          thumb("big.jpg", { width: 1280, height: 720 }),
        ],
      });
      expect(result.previewUrl).toBe("big.jpg");
      expect(result.thumbnailUrl).toBe("thumb.jpg");
    });

    it("пустой массив thumbnails → превью нет, используется thumbnail", () => {
      const result = summarizeFormats({
        thumbnail: "thumb.jpg",
        thumbnails: [],
      });
      expect(result.previewUrl).toBeNull();
      expect(result.thumbnailUrl).toBe("thumb.jpg");
    });

    it("нет картинок → оба null", () => {
      for (const result of [summarizeFormats(null), summarizeFormats({})]) {
        expect(result.previewUrl).toBeNull();
        expect(result.thumbnailUrl).toBeNull();
      }
    });
  });

  describe("summarizeFormats — размеры", () => {
    it("вычисляет размеры из filesize", () => {
      const info = {
        title: "Sized Video",
        duration: 100,
        formats: [
          video(1080, { filesize: 50_000_000 }),
          video(720, { filesize: 20_000_000 }),
          audio({ filesize: 5_000_000 }),
        ],
      };
      const result = summarizeFormats(info);
      expect(result.videoOptions[0].sizeBytes).toBe(50_000_000 + 5_000_000);
      expect(result.videoOptions[1].sizeBytes).toBe(20_000_000 + 5_000_000);
      // Аудио-оценка идёт от качества MP3 (V0/V9) и длительности, не от исходника
      expect(result.audioSizes["high"]).toBe(3_062_500);
      expect(result.audioSizes["low"]).toBe(812_500);
    });

    it("fallback на filesize_approx", () => {
      const info = {
        title: "Approx Video",
        duration: 60,
        formats: [
          video(720, { filesize_approx: 10_000_000 }),
          audio({ filesize_approx: 2_000_000 }),
        ],
      };
      const result = summarizeFormats(info);
      expect(result.videoOptions[0].sizeBytes).toBe(10_000_000 + 2_000_000);
    });

    it("fallback на tbr × duration", () => {
      const info = {
        title: "Tbr Video",
        duration: 100,
        formats: [video(720, { tbr: 1000 }), audio({ tbr: 128 })],
      };
      const result = summarizeFormats(info);
      // 1000*125*100=12_500_000 + 128*125*100=1_600_000
      expect(result.videoOptions[0].sizeBytes).toBe(12_500_000 + 1_600_000);
    });

    it("неизвестный размер → sizeBytes null", () => {
      const result = summarizeFormats({
        title: "Unknown Size",
        formats: [video(720), audio()],
      });
      expect(result.videoOptions[0].sizeBytes).toBeNull();
    });

    it("filesize приоритетнее filesize_approx и tbr", () => {
      const result = summarizeFormats({
        title: "Priority",
        duration: 100,
        formats: [video(720, { filesize: 42, filesize_approx: 999, tbr: 999 })],
      });
      expect(result.videoOptions[0].sizeBytes).toBe(42);
    });

    it("audioSizes различаются для high и low", () => {
      const result = summarizeFormats({
        title: "Audio Sizes",
        duration: 60,
        formats: [
          video(720, { filesize: 10_000_000 }),
          audio({ filesize: 3_000_000 }),
        ],
      });
      // high: 245*125*60=1_837_500; low: 65*125*60=487_500
      expect(result.audioSizes["high"]).toBe(1_837_500);
      expect(result.audioSizes["low"]).toBe(487_500);
    });

    it("без duration — audioSizes пусты", () => {
      const result = summarizeFormats({
        title: "No Duration",
        formats: [audio({ filesize: 3_000_000 })],
      });
      expect(result.audioSizes).toEqual({});
    });
  });

  describe("videoFormatSelector", () => {
    it("null — без ограничения высоты, все ветки со звуком", () => {
      const sel = videoFormatSelector(null);
      expect(sel).toContain("bestvideo[ext=mp4]+bestaudio[ext=m4a]");
      expect(sel).not.toContain("height");
      for (const branch of sel.split("/")) {
        expect(branch).toMatch(/bestaudio|acodec!=none/);
      }
    });

    it("cap высоты — height<=N во всех ветках", () => {
      const sel = videoFormatSelector(480);
      expect(sel).toContain(
        "bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]",
      );
      expect(sel).toContain("best[height<=480][acodec!=none]");
      for (const branch of sel.split("/")) {
        expect(branch).toMatch(/bestaudio|acodec!=none/);
      }
    });

    it("нет голого best без требования звука", () => {
      for (const cap of [null, 720]) {
        for (const branch of videoFormatSelector(cap).split("/")) {
          expect(branch).not.toBe("best");
        }
      }
    });
  });

  describe("buildYtdlpArgs", () => {
    const base = {
      url: "https://example.com",
      outputTemplate: "/tmp/%(ext)s",
    };

    it("видео: --format с селектором по videoHeight", () => {
      const args = buildYtdlpArgs({
        ...base,
        audioOnly: false,
        videoQuality: "medium",
        videoHeight: 480,
        audioQuality: "high",
      });
      expect(args).toContain("--format");
      expect(args).toContain(videoFormatSelector(480));
      expect(args).toContain("--no-playlist");
      expect(args).toContain("--newline");
      expect(args).not.toContain("--extract-audio");
    });

    it("videoQuality max без videoHeight — без ограничения высоты", () => {
      const args = buildYtdlpArgs({
        ...base,
        audioOnly: false,
        videoQuality: "max",
        videoHeight: null,
        audioQuality: "high",
      });
      expect(args).toContain(videoFormatSelector(null));
    });

    it("легаси без videoHeight: medium ≈ 1080p, min ≈ 720p", () => {
      const medium = buildYtdlpArgs({
        ...base,
        audioOnly: false,
        videoQuality: "medium",
        videoHeight: null,
        audioQuality: "high",
      });
      expect(medium).toContain(videoFormatSelector(1080));
      const min = buildYtdlpArgs({
        ...base,
        audioOnly: false,
        videoQuality: "min",
        videoHeight: null,
        audioQuality: "high",
      });
      expect(min).toContain(videoFormatSelector(720));
    });

    it("собирает аргументы для аудио", () => {
      const args = buildYtdlpArgs({
        ...base,
        audioOnly: true,
        videoQuality: "max",
        videoHeight: null,
        audioQuality: "low",
      });
      expect(args).toContain("--extract-audio");
      expect(args).toContain("--audio-format");
      expect(args).toContain("mp3");
      expect(args).toContain("9");
    });

    it("передаёт --ffmpeg-location", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        "/usr/local/bin",
      );
      expect(args).toContain("--ffmpeg-location");
      expect(args).toContain("/usr/local/bin");
    });

    it("передаёт --js-runtimes", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        null,
        { name: "deno", bin: "/opt/homebrew/bin/deno" },
      );
      expect(args).toContain("--js-runtimes");
      expect(args).toContain("deno:/opt/homebrew/bin/deno");
    });

    it("не передаёт --js-runtimes если null", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        null,
        null,
      );
      expect(args).not.toContain("--js-runtimes");
    });

    it("передаёт и --ffmpeg-location, и --js-runtimes вместе", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        "/resources/bin",
        { name: "deno", bin: "/resources/bin/deno" },
      );
      expect(args).toContain("--ffmpeg-location");
      expect(args).toContain("/resources/bin");
      expect(args).toContain("--js-runtimes");
      expect(args).toContain("deno:/resources/bin/deno");
    });

    it("передаёт --cookies-from-browser", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        null,
        null,
        "chrome",
      );
      expect(args).toContain("--cookies-from-browser");
      expect(args).toContain("chrome");
    });

    it("передаёт --cookies для файла cookies.txt (приоритетнее браузера)", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        null,
        null,
        "chrome",
        "/tmp/cookies.txt",
      );
      expect(args).toContain("--cookies");
      expect(args).toContain("/tmp/cookies.txt");
      expect(args).not.toContain("--cookies-from-browser");
    });

    it("передаёт --remote-components ejs:github (автообновление EJS-решателя)", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        null,
        null,
      );
      expect(args).toContain("--remote-components");
      expect(args).toContain("ejs:github");
    });

    it("не передаёт --cookies-from-browser если null", () => {
      const args = buildYtdlpArgs(
        {
          ...base,
          audioOnly: false,
          videoQuality: "max",
          videoHeight: 1080,
          audioQuality: "high",
        },
        null,
        null,
        null,
      );
      expect(args).not.toContain("--cookies-from-browser");
    });
  });

  describe("cookiesArgs", () => {
    it("браузер → пара аргументов", () => {
      expect(cookiesArgs("safari")).toEqual([
        "--cookies-from-browser",
        "safari",
      ]);
    });

    it("файл cookies.txt → --cookies с путём (приоритетнее браузера)", () => {
      expect(cookiesArgs("chrome", "/tmp/ck.txt")).toEqual([
        "--cookies",
        "/tmp/ck.txt",
      ]);
      expect(cookiesArgs(null, "/tmp/ck.txt")).toEqual([
        "--cookies",
        "/tmp/ck.txt",
      ]);
    });

    it("файл не задан → работает браузер; ничего не задано → пусто", () => {
      expect(cookiesArgs("safari", null)).toEqual([
        "--cookies-from-browser",
        "safari",
      ]);
      expect(cookiesArgs(null, null)).toEqual([]);
    });

    it("null / undefined → пусто", () => {
      expect(cookiesArgs(null)).toEqual([]);
      expect(cookiesArgs(undefined)).toEqual([]);
    });
  });

  describe("remoteComponentsArgs", () => {
    it("всегда разрешает автообновление EJS-скриптов с GitHub", () => {
      expect(remoteComponentsArgs()).toEqual([
        "--remote-components",
        "ejs:github",
      ]);
    });
  });
});
