import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import HomePage from "@/app/page";
import { TaskBoard } from "@/app/_components/task-board";
import type { Task } from "@/lib/tasks/client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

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

const board = (tasks: Task[] | null) => (
  <TaskBoard initial={tasks ? { ok: true, tasks } : { ok: false }} action={createTaskAction} />
);

async function submit(title: string, due: string) {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  fireEvent.change(screen.getByLabelText(/Due date/), { target: { value: due } });
  await act(async () => {
    fireEvent.submit(screen.getByRole("button", { name: "Add task" }).closest("form") as HTMLFormElement);
  });
}

const titleInput = () => screen.getByLabelText("Title") as HTMLInputElement;
const dueInput = () => screen.getByLabelText(/Due date/) as HTMLInputElement;
const tasksSection = () => screen.getByRole("region", { name: "Tasks" });

describe("AC-001.1 the list", () => {
  it("AC-001.1 lists every task in the given order with its due date or No due date", () => {
    render(
      board([
        { id: 1, title: "First", due_date: "2026-12-24" },
        { id: 2, title: "Second", due_date: null },
        { id: 3, title: "Third", due_date: "2027-01-02" },
      ]),
    );
    const items = within(tasksSection()).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["First2026-12-24", "SecondNo due date", "Third2027-01-02"]);
  });

  it("AC-001.1 shows No tasks yet for an empty list", () => {
    render(board([]));
    expect(within(tasksSection()).getByText("No tasks yet")).toBeInTheDocument();
    expect(within(tasksSection()).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("AC-001.1 the start page loads the tasks from the API on the server", async () => {
    fetchMock.mockResolvedValue(json([{ id: 1, title: "From API", due_date: "2026-12-24" }]));
    render(await HomePage());
    expect(screen.getByRole("heading", { level: 1, name: "Task board" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://api.test/tasks");
    expect(within(tasksSection()).getByText("From API")).toBeInTheDocument();
    expect(within(tasksSection()).getByText("2026-12-24")).toBeInTheDocument();
  });

  it("AC-001.1 the start page shows No tasks yet when the API answers []", async () => {
    fetchMock.mockResolvedValue(json([]));
    render(await HomePage());
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
  });
});

describe("AC-001.2 creating a task in the form", () => {
  it("AC-001.2 appends the new task at the end, empties the form and posts the typed values", async () => {
    fetchMock.mockResolvedValue(json({ id: 9, title: "Buy milk", due_date: "2026-12-24" }, 201));
    render(board([{ id: 1, title: "Existing", due_date: null }]));

    await submit("Buy milk", "2026-12-24");

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: "2026-12-24" });
    const items = within(tasksSection()).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["ExistingNo due date", "Buy milk2026-12-24"]);
    expect(titleInput().value).toBe("");
    expect(dueInput().value).toBe("");
    expect(screen.getByRole("status")).toHaveTextContent('Task "Buy milk" added.');
  });

  it("AC-001.2 an empty due date is sent as null and shown as No due date", async () => {
    fetchMock.mockResolvedValue(json({ id: 2, title: "Buy milk", due_date: null }, 201));
    render(board([]));
    await submit("Buy milk", "");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: null });
    expect(within(tasksSection()).getByText("No due date")).toBeInTheDocument();
    expect(within(tasksSection()).queryByText("No tasks yet")).not.toBeInTheDocument();
  });
});

describe("AC-001.4 validation messages in the form", () => {
  it.each([
    ["empty title", "", "2026-12-24", "title"],
    ["whitespace title", "   ", "", "title"],
    ["201-character title", "x".repeat(201), "", "title"],
    ["impossible date", "Buy milk", "2026-02-30", "due_date"],
  ])("AC-001.4 %s: message next to the field, values stay, no request", async (_n, title, due, field) => {
    render(board([]));
    await submit(title, due);

    expect(fetchMock).not.toHaveBeenCalled();
    const message = document.getElementById(`${field}-error`);
    expect(message).not.toBeNull();
    expect(message).toHaveAttribute("role", "alert");
    expect(message?.textContent?.length).toBeGreaterThan(0);
    const input = field === "title" ? titleInput() : dueInput();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toContain(`${field}-error`);
    expect(titleInput().value).toBe(title);
    expect(dueInput().value).toBe(due);
  });
});

describe("AC-001.5 API 422 shown at the field", () => {
  it("AC-001.5 shows each msg next to its field and keeps the values", async () => {
    fetchMock.mockResolvedValue(
      json(
        {
          detail: [
            { loc: ["body", "title"], type: "string_too_long", msg: "title from api" },
            { loc: ["body", "due_date"], type: "value_error", msg: "date from api" },
          ],
        },
        422,
      ),
    );
    render(board([]));
    await submit("Buy milk", "2026-12-24");

    expect(document.getElementById("title-error")).toHaveTextContent("title from api");
    expect(document.getElementById("due_date-error")).toHaveTextContent("date from api");
    expect(titleInput().value).toBe("Buy milk");
    expect(dueInput().value).toBe("2026-12-24");
    expect(within(tasksSection()).getByText("No tasks yet")).toBeInTheDocument();
  });
});

describe("AC-001.6 the list cannot be loaded", () => {
  it("AC-001.6 the board shows the load message and no list", () => {
    render(board(null));
    expect(within(tasksSection()).getByRole("alert")).toHaveTextContent("Tasks could not be loaded. Please try again later.");
    expect(within(tasksSection()).queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it.each([
    ["503", () => fetchMock.mockResolvedValue(json({ detail: "Task store unavailable" }, 503))],
    ["500", () => fetchMock.mockResolvedValue(json({}, 500))],
    ["refused connection", () => fetchMock.mockRejectedValue(new TypeError("fetch failed: ECONNREFUSED 127.0.0.1:8080"))],
  ])("AC-001.6 the start page with the API %s shows the message and no trace", async (_n, arrange) => {
    arrange();
    const { container } = render(await HomePage());
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/ECONNREFUSED|TypeError|fetch failed|503|\bat .*\(|Task store unavailable/);
  });

  it("AC-001.6 the start page shows the message when the API answers after more than 5 seconds", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_u: unknown, init?: RequestInit) =>
        new Promise((_res, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")))),
    );
    const page = HomePage();
    await vi.advanceTimersByTimeAsync(5001);
    render(await page);
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
  });
});

describe("AC-001.7 create failures in the form", () => {
  it.each([
    ["409", () => fetchMock.mockResolvedValue(json({ detail: "Task limit of 1000 reached" }, 409)), "The task limit of 1000 is reached."],
    [
      "503",
      () => fetchMock.mockResolvedValue(json({ detail: "Task store unavailable" }, 503)),
      "The task store is unavailable. Please try again later.",
    ],
    ["500", () => fetchMock.mockResolvedValue(json({}, 500)), "The task could not be created. Please try again later."],
    [
      "refused connection",
      () => fetchMock.mockRejectedValue(new TypeError("fetch failed ECONNREFUSED")),
      "The task could not be created. Please try again later.",
    ],
  ])("AC-001.7 API %s shows the message, keeps the values, no trace", async (_n, arrange, text) => {
    arrange();
    const { container } = render(board([]));
    await submit("Buy milk", "2026-12-24");

    const message = document.getElementById("form-message");
    expect(message).toHaveAttribute("role", "alert");
    expect(message).toHaveTextContent(text);
    expect(titleInput().value).toBe("Buy milk");
    expect(dueInput().value).toBe("2026-12-24");
    expect(document.getElementById("title-error")).toBeNull();
    expect(document.getElementById("due_date-error")).toBeNull();
    expect(container.textContent).not.toMatch(/ECONNREFUSED|TypeError|fetch failed|\bat .*\(/);
    expect(within(tasksSection()).getByText("No tasks yet")).toBeInTheDocument();
  });

  it("AC-001.7 a timeout after more than 5 seconds shows the unlisted message and keeps the values", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_u: unknown, init?: RequestInit) =>
        new Promise((_res, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")))),
    );
    render(board([]));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
    fireEvent.change(screen.getByLabelText(/Due date/), { target: { value: "2026-12-24" } });
    await act(async () => {
      fireEvent.submit(screen.getByRole("button", { name: "Add task" }).closest("form") as HTMLFormElement);
      await vi.advanceTimersByTimeAsync(5001);
    });
    expect(document.getElementById("form-message")).toHaveTextContent("The task could not be created. Please try again later.");
    expect(titleInput().value).toBe("Buy milk");
    expect(dueInput().value).toBe("2026-12-24");
  });
});
