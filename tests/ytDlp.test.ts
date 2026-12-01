import { describe, it, expect } from "vitest";
import { tailLines } from "../src/main/downloader/ytDlp";

describe("tailLines", () => {
  it("склеивает последние непустые строки через « | »", () => {
    expect(tailLines("a\n\nb\nc\nd\n", 2)).toBe("c | d");
  });

  it("по умолчанию — три строки", () => {
    expect(tailLines("1\n2\n3\n4")).toBe("2 | 3 | 4");
  });

  it("пустой текст → пустая строка", () => {
    expect(tailLines("  \n \n")).toBe("");
  });
});
