import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_TIMEOUT_MS, createTask, listTasks } from "@/lib/tasks/client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fetch that never answers and rejects when its signal aborts. */
function hangingFetch() {
  return vi.fn((_url: unknown, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
  });
}

beforeEach(() => {
  vi.stubEnv("API_URL", "http://api.test:9000/");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AC-001.1 listTasks", () => {
  it("AC-001.1 calls GET API_URL/tasks (trailing slash stripped, no-store) and keeps the order returned", async () => {
    const tasks = [
      { id: 3, title: "third", due_date: null },
      { id: 1, title: "first", due_date: "2026-12-24" },
    ];
    const fetchMock = vi.fn().mockResolvedValue(json(tasks));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listTasks()).resolves.toEqual({ ok: true, tasks });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://api.test:9000/tasks");
    expect(init?.method ?? "GET").toBe("GET");
    expect(init?.cache).toBe("no-store");
  });

  it("AC-001.1 answers an empty list for []", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json([])));
    await expect(listTasks()).resolves.toEqual({ ok: true, tasks: [] });
  });

  it("AC-001.1 uses http://localhost:8080 when API_URL is unset", async () => {
    vi.stubEnv("API_URL", undefined);
    const fetchMock = vi.fn().mockResolvedValue(json([]));
    vi.stubGlobal("fetch", fetchMock);
    await listTasks();
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:8080/tasks");
  });
});

describe("AC-001.6 listTasks failures", () => {
  it.each([[503], [500], [404], [201]])("AC-001.6 status %s is a failure", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json([], status)));
    await expect(listTasks()).resolves.toEqual({ ok: false });
  });

  it("AC-001.6 a 200 that is not an array of tasks is a failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ detail: "x" })));
    await expect(listTasks()).resolves.toEqual({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json([{ id: "1", title: "t", due_date: null }])));
    await expect(listTasks()).resolves.toEqual({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })));
    await expect(listTasks()).resolves.toEqual({ ok: false });
  });

  it("AC-001.6 a refused connection is a failure, never a throw", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(listTasks()).resolves.toEqual({ ok: false });
  });

  it("AC-001.6 gives up after 5 seconds, without retry", async () => {
    vi.useFakeTimers();
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);
    expect(API_TIMEOUT_MS).toBe(5000);
    const result = listTasks();
    await vi.advanceTimersByTimeAsync(5001);
    await expect(result).resolves.toEqual({ ok: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("AC-001.2 createTask", () => {
  it("AC-001.2 posts the title as typed and the due date as JSON", async () => {
    const created = { id: 7, title: " Buy milk ", due_date: "2026-12-24" };
    const fetchMock = vi.fn().mockResolvedValue(json(created, 201));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createTask({ title: " Buy milk ", due_date: "2026-12-24" })).resolves.toEqual({ kind: "created", task: created });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://api.test:9000/tasks");
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(new Headers(init.headers).get("content-type")).toContain("application/json");
    expect(JSON.parse(init.body)).toEqual({ title: " Buy milk ", due_date: "2026-12-24" });
  });

  it("AC-001.2 posts due_date null when there is none", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ id: 1, title: "Buy milk", due_date: null }, 201));
    vi.stubGlobal("fetch", fetchMock);
    await createTask({ title: "Buy milk", due_date: null });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: null });
  });
});

describe("AC-001.5 createTask 422", () => {
  it("AC-001.5 maps each detail item to the last element of loc, first msg per field wins", async () => {
    const detail = [
      { loc: ["body", "title"], type: "string_too_long", msg: "too long" },
      { loc: ["body", "title"], type: "value_error", msg: "second" },
      { loc: "due_date", type: "value_error", msg: "bad date" },
      { loc: ["body", "other"], type: "x", msg: "ignored" },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ detail }, 422)));
    await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({
      kind: "invalid",
      fields: { title: "too long", due_date: "bad date" },
    });
  });

  it("AC-001.5 a 422 without a usable detail item is failed", async () => {
    for (const body of [{ detail: "nope" }, { detail: [] }, { detail: [{ loc: ["body", "x"], msg: "m" }] }]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(body, 422)));
      await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({ kind: "failed" });
    }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("oops", { status: 422 })));
    await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({ kind: "failed" });
  });
});

describe("AC-001.7 createTask other answers", () => {
  it("AC-001.7 409 is limit and 503 is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ detail: "Task limit of 1000 reached" }, 409)));
    await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({ kind: "limit" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ detail: "Task store unavailable" }, 503)));
    await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({ kind: "unavailable" });
  });

  it.each([[500], [404], [200], [302]])("AC-001.7 unlisted status %s is failed", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, status)));
    await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({ kind: "failed" });
  });

  it("AC-001.7 a 201 with an invalid body is failed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ id: "x" }, 201)));
    await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({ kind: "failed" });
  });

  it("AC-001.7 a refused connection is failed, never a throw", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(createTask({ title: "t", due_date: null })).resolves.toEqual({ kind: "failed" });
  });

  it("AC-001.7 gives up after 5 seconds and does not retry", async () => {
    vi.useFakeTimers();
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);
    const result = createTask({ title: "t", due_date: null });
    await vi.advanceTimersByTimeAsync(5001);
    await expect(result).resolves.toEqual({ kind: "failed" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
