/**
 * Тесты оповещений: чистая логика notificationFor + подписка на jobEvents.
 * electron мокается (Notification/BrowserWindow/shell) по образцу settings.test.ts.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import type { Job, PlaylistGroupSummary } from "../src/shared/types";

const h = vi.hoisted(() => ({
  shown: [] as Array<{ title: string; body: string; click: () => void }>,
  revealed: [] as string[],
  focusCount: 0,
}));

vi.mock("electron", () => {
  class MockNotification {
    static isSupported = (): boolean => true;
    private readonly handlers: Record<string, () => void> = {};
    constructor(private readonly opts: { title: string; body: string }) {}
    on(event: string, cb: () => void): void {
      this.handlers[event] = cb;
    }
    show(): void {
      h.shown.push({
        title: this.opts.title,
        body: this.opts.body,
        click: () => this.handlers["click"]?.(),
      });
    }
  }
  return {
    Notification: MockNotification,
    BrowserWindow: {
      getAllWindows: () => [
        {
          isDestroyed: () => false,
          show: () => void (h.focusCount += 1),
          focus: () => {},
        },
      ],
    },
    shell: {
      showItemInFolder: (p: string) => void h.revealed.push(p),
    },
  };
});

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-1",
    url: "https://youtube.com/watch?v=abc",
    status: "processing",
    title: "Мой ролик",
    progress: 42,
    speed: "1.2MiB/s",
    audioOnly: false,
    videoQuality: "max",
    videoHeight: 1080,
    audioQuality: "high",
    error: null,
    errorDetail: null,
    filePath: null,
    fileName: null,
    fileSize: null,
    playlist: null,
    createdAt: 1700000000,
    ...overrides,
  };
}

/** Свежий модуль оповещений на каждый тест (сбрасывает wired и lastStatus). */
async function fresh() {
  vi.resetModules();
  const notifications = await import("../src/main/notifications");
  const { jobEvents } = await import("../src/main/downloader/events");
  return { ...notifications, jobEvents };
}

afterEach(() => {
  h.shown.length = 0;
  h.revealed.length = 0;
  h.focusCount = 0;
});

describe("notificationFor", () => {
  it("done → «Загрузка завершена» с названием и reveal файла", async () => {
    const { notificationFor } = await fresh();
    expect(
      notificationFor(
        "processing",
        makeJob({ status: "done", filePath: "/tmp/a.mp4", fileName: "a.mp4" }),
      ),
    ).toEqual({
      title: "Загрузка завершена",
      body: "Мой ролик",
      action: { type: "reveal", filePath: "/tmp/a.mp4" },
    });
  });

  it("error → «Ошибка загрузки» с деталями и focus", async () => {
    const { notificationFor } = await fresh();
    expect(
      notificationFor(
        "processing",
        makeJob({
          status: "error",
          error: "download_failed",
          errorDetail: "yt-dlp завершился с кодом 1",
        }),
      ),
    ).toEqual({
      title: "Ошибка загрузки",
      body: "yt-dlp завершился с кодом 1",
      action: { type: "focus" },
    });
  });

  it("en: done → «Download complete»", async () => {
    const { notificationFor } = await fresh();
    expect(
      notificationFor(
        "processing",
        makeJob({ status: "done", filePath: "/tmp/a.mp4", fileName: "a.mp4" }),
        "en",
      ),
    ).toEqual({
      title: "Download complete",
      body: "Мой ролик",
      action: { type: "reveal", filePath: "/tmp/a.mp4" },
    });
  });

  it("незавершённые статусы → null", async () => {
    const { notificationFor } = await fresh();
    expect(notificationFor(undefined, makeJob({ status: "pending" }))).toBe(
      null,
    );
    expect(notificationFor("pending", makeJob({ status: "processing" }))).toBe(
      null,
    );
  });

  it("cancelled → null (отмену не оповещаем)", async () => {
    const { notificationFor } = await fresh();
    expect(
      notificationFor("processing", makeJob({ status: "cancelled" })),
    ).toBe(null);
  });

  it("повторный апдейт done → null (без дублей)", async () => {
    const { notificationFor } = await fresh();
    expect(notificationFor("done", makeJob({ status: "done" }))).toBe(null);
  });

  it("без названия — фолбэк на имя файла", async () => {
    const { notificationFor } = await fresh();
    const payload = notificationFor(
      "processing",
      makeJob({
        status: "done",
        title: null,
        fileName: "video.mp4",
        filePath: "/tmp/video.mp4",
      }),
    );
    expect(payload?.body).toBe("video.mp4");
  });

  it("длинный текст обрезается до 200 символов", async () => {
    const { notificationFor } = await fresh();
    const payload = notificationFor(
      "processing",
      makeJob({ status: "error", errorDetail: "x".repeat(500) }),
    );
    expect(payload?.body).toHaveLength(200);
  });

  it("done без файла → focus (reveal не на что)", async () => {
    const { notificationFor } = await fresh();
    const payload = notificationFor(
      "processing",
      makeJob({ status: "done", filePath: null }),
    );
    expect(payload?.action).toEqual({ type: "focus" });
  });
});

describe("initNotifications", () => {
  it("одно оповещение на переход в done; клик → reveal в Finder", async () => {
    const { initNotifications, jobEvents } = await fresh();
    initNotifications();

    jobEvents.emit("updated", makeJob({ status: "processing" }));
    jobEvents.emit("updated", makeJob({ status: "processing", progress: 50 }));
    jobEvents.emit(
      "updated",
      makeJob({
        status: "done",
        progress: 100,
        filePath: "/tmp/a.mp4",
        fileName: "a.mp4",
      }),
    );
    // повторный апдейт терминального статуса не должен дублировать
    jobEvents.emit(
      "updated",
      makeJob({
        status: "done",
        progress: 100,
        filePath: "/tmp/a.mp4",
        fileName: "a.mp4",
      }),
    );

    expect(h.shown).toHaveLength(1);
    expect(h.shown[0].title).toBe("Загрузка завершена");
    h.shown[0].click();
    expect(h.revealed).toEqual(["/tmp/a.mp4"]);
  });

  it("ошибка → оповещение; клик → фокус окна", async () => {
    const { initNotifications, jobEvents } = await fresh();
    initNotifications();

    jobEvents.emit("updated", makeJob({ status: "processing" }));
    jobEvents.emit(
      "updated",
      makeJob({ status: "error", errorDetail: "boom" }),
    );

    expect(h.shown).toHaveLength(1);
    expect(h.shown[0].title).toBe("Ошибка загрузки");
    h.shown[0].click();
    expect(h.focusCount).toBe(1);
  });

  it("отмена не порождает оповещений", async () => {
    const { initNotifications, jobEvents } = await fresh();
    initNotifications();

    jobEvents.emit("updated", makeJob({ status: "processing" }));
    jobEvents.emit("updated", makeJob({ status: "cancelled" }));

    expect(h.shown).toHaveLength(0);
  });

  it("deleted сбрасывает историю статусов задачи", async () => {
    const { initNotifications, jobEvents } = await fresh();
    initNotifications();

    jobEvents.emit(
      "updated",
      makeJob({ status: "done", filePath: "/tmp/a.mp4", fileName: "a.mp4" }),
    );
    jobEvents.emit("deleted", "job-1");
    // та же задача «создана заново» и снова завершилась — оповещаем
    jobEvents.emit(
      "updated",
      makeJob({ status: "done", filePath: "/tmp/b.mp4", fileName: "b.mp4" }),
    );

    expect(h.shown).toHaveLength(2);
    expect(h.revealed).toEqual([]);
    h.shown[1].click();
    expect(h.revealed).toEqual(["/tmp/b.mp4"]);
  });
});

describe("groupNotificationFor (плейлисты)", () => {
  const summary = (over: Partial<PlaylistGroupSummary> = {}) => ({
    playlistId: "g1",
    title: "Мой плейлист",
    total: 10,
    done: 8,
    error: 2,
    cancelled: 0,
    ...over,
  });

  it("все скачаны → «Плейлист скачан» с названием и счётом", async () => {
    const { groupNotificationFor } = await fresh();
    const payload = groupNotificationFor(summary({ done: 10, error: 0 }));
    expect(payload).toEqual({
      title: "Плейлист скачан",
      body: "«Мой плейлист»: скачано 10 из 10",
      action: { type: "focus" },
    });
  });

  it("есть ошибки → «Плейлист скачан частично» с числом ошибок", async () => {
    const { groupNotificationFor } = await fresh();
    const payload = groupNotificationFor(summary());
    expect(payload?.title).toBe("Плейлист скачан частично");
    expect(payload?.body).toBe("«Мой плейлист»: скачано 8 из 10, ошибок: 2");
  });

  it("всё отменено → null (отмену не оповещаем)", async () => {
    const { groupNotificationFor } = await fresh();
    expect(
      groupNotificationFor(summary({ done: 0, error: 0, cancelled: 10 })),
    ).toBe(null);
  });

  it("en: «Playlist downloaded» / «Playlist partially downloaded»", async () => {
    const { groupNotificationFor } = await fresh();
    expect(
      groupNotificationFor(summary({ done: 10, error: 0 }), "en")?.title,
    ).toBe("Playlist downloaded");
    expect(groupNotificationFor(summary(), "en")?.body).toBe(
      "“Мой плейлист”: 8 of 10 downloaded, errors: 2",
    );
  });
});

describe("initNotifications: плейлисты", () => {
  it("поштучные оповещения задач плейлиста молчат; groupFinished → одно сводное", async () => {
    const { initNotifications, jobEvents } = await fresh();
    initNotifications();

    const playlist = { id: "g1", title: "Мой плейлист", index: 1, total: 2 };
    jobEvents.emit(
      "updated",
      makeJob({
        status: "done",
        playlist,
        filePath: "/tmp/a.mp4",
        fileName: "a.mp4",
      }),
    );
    jobEvents.emit(
      "updated",
      makeJob({
        status: "error",
        playlist: { ...playlist, index: 2 },
        errorDetail: "boom",
      }),
    );
    // поштучных оповещений быть не должно
    expect(h.shown).toHaveLength(0);

    jobEvents.emit("groupFinished", {
      playlistId: "g1",
      title: "Мой плейлист",
      total: 2,
      done: 1,
      error: 1,
      cancelled: 0,
    });

    expect(h.shown).toHaveLength(1);
    expect(h.shown[0].title).toBe("Плейлист скачан частично");
    h.shown[0].click();
    expect(h.focusCount).toBe(1);
  });
});
