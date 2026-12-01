import { describe, it, expect } from "vitest";
import { parseProgressLine } from "../src/main/downloader/progress";

describe("parseProgressLine", () => {
  it("парсит процент и скорость", () => {
    const result = parseProgressLine(
      "[download]  55.5% of 10.00MiB at 2.34MiB/s ETA 00:02",
    );
    expect(result).toEqual({ progress: 56, speed: "2.34MiB/s" });
  });

  it("парсит процент без скорости", () => {
    const result = parseProgressLine("[download]  10.0% of 10.00MiB");
    expect(result).toEqual({ progress: 10, speed: null });
  });

  it("возвращает null для не-прогрессных строк", () => {
    expect(parseProgressLine("[youtube] Downloading webpage")).toBeNull();
    expect(parseProgressLine("")).toBeNull();
  });

  it("округляет до целого", () => {
    const result = parseProgressLine(
      "[download]  99.9% of 1.00MiB at 500.00KiB/s",
    );
    expect(result).toEqual({ progress: 100, speed: "500.00KiB/s" });
  });
});
