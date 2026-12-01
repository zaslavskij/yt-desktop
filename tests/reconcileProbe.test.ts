/**
 * Тесты согласования формы загрузки с доступными форматами
 * (renderer, чистая логика — lib/reconcileProbe).
 */
import { describe, it, expect } from "vitest";
import { reconcileFormWithProbe } from "../src/renderer/src/lib/reconcileProbe";
import type { ProbeResult, VideoOption } from "../src/shared/types";

function opt(tier: VideoOption["tier"], height: number): VideoOption {
  return { tier, width: null, height, sizeBytes: null };
}

function probe(over: Partial<ProbeResult> = {}): ProbeResult {
  return {
    title: "t",
    duration: 10,
    hasVideo: true,
    hasAudio: true,
    videoOptions: [opt("max", 1080), opt("medium", 720), opt("min", 360)],
    audioOptions: ["high", "low"],
    audioSizes: {},
    previewUrl: null,
    thumbnailUrl: null,
    ...over,
  };
}

describe("reconcileFormWithProbe", () => {
  it("согласованная форма → null", () => {
    expect(
      reconcileFormWithProbe(probe(), {
        audioOnly: false,
        videoQuality: "max",
      }),
    ).toBeNull();
  });

  it("только аудио → переключает на аудио", () => {
    expect(
      reconcileFormWithProbe(probe({ videoOptions: [] }), {
        audioOnly: false,
        videoQuality: "max",
      }),
    ).toEqual({ audioOnly: true });
  });

  it("только видео при audioOnly → переключает на видео и первый доступный tier", () => {
    expect(
      reconcileFormWithProbe(
        probe({
          audioOptions: [],
          audioSizes: {},
          videoOptions: [opt("max", 1080), opt("medium", 720)],
        }),
        { audioOnly: true, videoQuality: "min" },
      ),
    ).toEqual({ audioOnly: false, videoQuality: "max" });
  });

  it("недоступный tier → первый доступный", () => {
    expect(
      reconcileFormWithProbe(
        probe({ videoOptions: [opt("max", 1080), opt("medium", 720)] }),
        { audioOnly: false, videoQuality: "min" },
      ),
    ).toEqual({ videoQuality: "max" });
  });

  it("audioOnly=true не трогает videoQuality", () => {
    expect(
      reconcileFormWithProbe(probe(), { audioOnly: true, videoQuality: "min" }),
    ).toBeNull();
  });

  it("нет ни видео, ни аудио → null", () => {
    expect(
      reconcileFormWithProbe(
        probe({ videoOptions: [], audioOptions: [], audioSizes: {} }),
        { audioOnly: false, videoQuality: "max" },
      ),
    ).toBeNull();
  });
});
