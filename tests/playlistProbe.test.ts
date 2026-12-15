import { describe, it, expect } from "vitest";
import {
  looksLikePlaylistUrl,
  extractSingleVideoId,
  summarizePlaylist,
} from "../src/main/downloader/formats";

describe("looksLikePlaylistUrl", () => {
  it("распознаёт ссылки плейлистов и каналы", () => {
    expect(looksLikePlaylistUrl("https://youtube.com/playlist?list=PL1")).toBe(
      true,
    );
    expect(
      looksLikePlaylistUrl("https://www.youtube.com/watch?v=abc&list=PL1"),
    ).toBe(true);
    expect(looksLikePlaylistUrl("https://www.youtube.com/@user/videos")).toBe(
      true,
    );
    expect(looksLikePlaylistUrl("https://www.youtube.com/channel/UC123")).toBe(
      true,
    );
  });

  it("одиночные видео и посторонние ссылки — не плейлисты", () => {
    expect(looksLikePlaylistUrl("https://youtube.com/watch?v=abc")).toBe(false);
    expect(looksLikePlaylistUrl("https://youtu.be/abc")).toBe(false);
    expect(looksLikePlaylistUrl("https://vimeo.com/12345")).toBe(false);
  });
});

describe("extractSingleVideoId", () => {
  it("извлекает id из всех форматов ссылок YouTube", () => {
    expect(extractSingleVideoId("https://youtube.com/watch?v=abc123")).toBe(
      "abc123",
    );
    expect(
      extractSingleVideoId("https://www.youtube.com/watch?v=abc123&list=PL1"),
    ).toBe("abc123");
    expect(extractSingleVideoId("https://youtu.be/abc123?t=10")).toBe("abc123");
    expect(extractSingleVideoId("https://www.youtube.com/shorts/abc123")).toBe(
      "abc123",
    );
    expect(extractSingleVideoId("https://www.youtube.com/embed/abc123")).toBe(
      "abc123",
    );
  });

  it("ссылки без конкретного видео и не-YouTube → null", () => {
    expect(extractSingleVideoId("https://youtube.com/playlist?list=PL1")).toBe(
      null,
    );
    expect(extractSingleVideoId("https://www.youtube.com/@user/videos")).toBe(
      null,
    );
    expect(extractSingleVideoId("https://vimeo.com/12345")).toBe(null);
    expect(extractSingleVideoId("не ссылка")).toBe(null);
  });
});

describe("summarizePlaylist", () => {
  const rawPlaylist = {
    _type: "playlist",
    title: "Мой плейлист",
    thumbnail: "https://img/thumb.jpg",
    entries: [
      {
        id: "fake0000001",
        url: "https://www.youtube.com/watch?v=fake0000001",
        title: "Ролик 1",
        duration: 100,
      },
      {
        id: "fake0000002",
        webpage_url: "https://www.youtube.com/watch?v=fake0000002",
        title: "Ролик 2",
        duration: 200,
        thumbnail: "https://img/entry-thumb.jpg",
      },
    ],
  };

  it("разбирает состав: id/url/заголовки/длительность", () => {
    const result = summarizePlaylist(
      rawPlaylist,
      "https://youtube.com/playlist?list=PL1",
    );
    expect(result).not.toBeNull();
    expect(result!.kind).toBe("playlist");
    expect(result!.title).toBe("Мой плейлист");
    expect(result!.entries).toEqual([
      {
        id: "fake0000001",
        url: "https://www.youtube.com/watch?v=fake0000001",
        title: "Ролик 1",
        duration: 100,
        thumbnailUrl: null,
      },
      {
        id: "fake0000002",
        url: "https://www.youtube.com/watch?v=fake0000002",
        title: "Ролик 2",
        duration: 200,
        thumbnailUrl: "https://img/entry-thumb.jpg",
      },
    ]);
    expect(result!.totalDuration).toBe(300);
    expect(result!.thumbnailUrl).toBe("https://img/thumb.jpg");
    expect(result!.hasSingleVideo).toBe(false);
  });

  it("hasSingleVideo — для watch?v=…&list=…", () => {
    const result = summarizePlaylist(
      rawPlaylist,
      "https://www.youtube.com/watch?v=fake0000001&list=PL1",
    );
    expect(result!.hasSingleVideo).toBe(true);
  });

  it("не плейлист (нет entries) → null", () => {
    expect(
      summarizePlaylist(
        { _type: "video", title: "Ролик" },
        "https://youtube.com/watch?v=abc",
      ),
    ).toBeNull();
  });

  it("фильтрует null-записи, повторы id и записи без URL", () => {
    const result = summarizePlaylist(
      {
        _type: "playlist",
        title: "P",
        entries: [
          {
            id: "fake0000001",
            url: "https://www.youtube.com/watch?v=fake0000001",
            title: "Ролик 1",
            duration: 100,
          },
          { id: "fake0000001", title: "Дубликат", duration: 100 },
          null,
          { id: "zzz", title: "Без URL", duration: 50 },
        ],
      },
      "https://youtube.com/playlist?list=PL1",
    );
    expect(result!.entries).toHaveLength(1);
    expect(result!.entries[0].title).toBe("Ролик 1");
  });

  it("URL элемента собирается по id для YouTube-записей без url", () => {
    const result = summarizePlaylist(
      {
        _type: "playlist",
        title: "P",
        entries: [{ id: "fake0000003", ie_key: "Youtube", title: "Ролик" }],
      },
      "https://youtube.com/playlist?list=PL1",
    );
    expect(result!.entries[0].url).toBe(
      "https://www.youtube.com/watch?v=fake0000003",
    );
  });

  it("totalDuration = null, если длительности неизвестны", () => {
    const result = summarizePlaylist(
      {
        _type: "playlist",
        title: "P",
        entries: [{ id: "fake0000001", url: "https://e.com/1" }],
      },
      "https://youtube.com/playlist?list=PL1",
    );
    expect(result!.totalDuration).toBeNull();
    expect(result!.entries[0].duration).toBeNull();
    // заголовок-заглушка, когда у записи нет title
    expect(result!.entries[0].title).toBe("—");
  });
});
