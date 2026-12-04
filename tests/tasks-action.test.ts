import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { initialFormState } from "@/lib/tasks/form-state";
import type { FormState } from "@/lib/tasks/form-state";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function form(title: string | null, due?: string | null) {
  const data = new FormData();
  if (title !== null) data.set("title", title);
  if (due !== null && due !== undefined) data.set("due_date", due);
  return data;
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv("API_URL", "http://api.test");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("AC-001.2 createTaskAction creates", () => {
  it("AC-001.2 sends POST /tasks with the typed values and empties the form on 201", async () => {
    const task = { id: 1, title: "Buy milk", due_date: "2026-12-24" };
    fetchMock.mockResolvedValue(json(task, 201));

    const state = await createTaskAction(initialFormState, form("Buy milk", "2026-12-24"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://api.test/tasks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ title: "Buy milk", due_date: "2026-12-24" });
    expect(state.values).toEqual({ title: "", due_date: "" });
    expect(state.created).toEqual(task);
    expect(state.added).toEqual([task]);
    expect(state.fields).toEqual({});
    expect(state.form).toBeNull();
    expect(state.seq).toBe(initialFormState.seq + 1);
  });

  it("AC-001.2 sends due_date null for an empty date field and appends to earlier additions", async () => {
    const first = { id: 1, title: "a", due_date: null };
    const second = { id: 2, title: "Buy milk", due_date: null };
    fetchMock.mockResolvedValue(json(second, 201));
    const prev: FormState = { ...initialFormState, seq: 1, added: [first] };

    const state = await createTaskAction(prev, form("Buy milk", ""));

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: null });
    expect(state.added).toEqual([first, second]);
    expect(state.seq).toBe(2);
  });
});

describe("AC-001.4 createTaskAction validates before sending", () => {
  it.each([
    ["missing title", null, "", "title"],
    ["empty title", "", "", "title"],
    ["whitespace title", "   ", "", "title"],
    ["201-character title", "x".repeat(201), "", "title"],
    ["impossible date", "Buy milk", "2026-02-30", "due_date"],
    ["malformed date", "Buy milk", "24.12.2026", "due_date"],
  ])("AC-001.4 %s: message at the field, values kept, no POST", async (_n, title, due, field) => {
    const state = await createTaskAction(initialFormState, form(title, due));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(Object.keys(state.fields)).toEqual([field]);
    expect(state.fields[field as "title" | "due_date"]).toBeTruthy();
    expect(state.form).toBeNull();
    expect(state.values).toEqual({ title: title ?? "", due_date: due });
    expect(state.created).toBeNull();
  });

  it("AC-001.4 keeps earlier additions when validation fails", async () => {
    const added = [{ id: 1, title: "a", due_date: null }];
    const state = await createTaskAction({ ...initialFormState, seq: 1, added }, form("", ""));
    expect(state.added).toEqual(added);
  });
});

describe("AC-001.5 createTaskAction 422", () => {
  it("AC-001.5 shows each msg at the field named by the last loc element and keeps the values", async () => {
    fetchMock.mockResolvedValue(
      json(
        {
          detail: [
            { loc: ["body", "title"], type: "value_error", msg: "Value error, title blank" },
            { loc: ["body", "due_date"], type: "value_error", msg: "bad date from api" },
          ],
        },
        422,
      ),
    );
    const state = await createTaskAction(initialFormState, form("Buy milk", "2026-12-24"));
    expect(state.fields).toEqual({ title: "Value error, title blank", due_date: "bad date from api" });
    expect(state.form).toBeNull();
    expect(state.values).toEqual({ title: "Buy milk", due_date: "2026-12-24" });
    expect(state.created).toBeNull();
  });
});

describe("AC-001.7 createTaskAction failures", () => {
  const values = { title: "Buy milk", due_date: "2026-12-24" };

  it("AC-001.7 409 shows the limit message", async () => {
    fetchMock.mockResolvedValue(json({ detail: "Task limit of 1000 reached" }, 409));
    const state = await createTaskAction(initialFormState, form("Buy milk", "2026-12-24"));
    expect(state.form).toBe("The task limit of 1000 is reached.");
    expect(state.fields).toEqual({});
    expect(state.values).toEqual(values);
  });

  it("AC-001.7 503 shows the store-unavailable message", async () => {
    fetchMock.mockResolvedValue(json({ detail: "Task store unavailable" }, 503));
    const state = await createTaskAction(initialFormState, form("Buy milk", "2026-12-24"));
    expect(state.form).toBe("The task store is unavailable. Please try again later.");
    expect(state.values).toEqual(values);
  });

  it.each([
    ["500", () => fetchMock.mockResolvedValue(json({}, 500))],
    ["refused connection", () => fetchMock.mockRejectedValue(new TypeError("fetch failed"))],
    ["non-JSON 422", () => fetchMock.mockResolvedValue(new Response("oops", { status: 422 }))],
  ])("AC-001.7 %s shows the unlisted message", async (_n, arrange) => {
    arrange();
    const state = await createTaskAction(initialFormState, form("Buy milk", "2026-12-24"));
    expect(state.form).toBe("The task could not be created. Please try again later.");
    expect(state.values).toEqual(values);
    expect(state.fields).toEqual({});
  });

  it("AC-001.7 a timeout after more than 5 seconds shows the unlisted message", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_u: unknown, init?: RequestInit) =>
        new Promise((_res, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")))),
    );
    const result = createTaskAction(initialFormState, form("Buy milk", "2026-12-24"));
    await vi.advanceTimersByTimeAsync(5001);
    const state = await result;
    expect(state.form).toBe("The task could not be created. Please try again later.");
    expect(state.values).toEqual(values);
  });
});
