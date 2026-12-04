import { describe, expect, it } from "vitest";

import { validateTask } from "@/lib/tasks/validate";

describe("AC-001.4 validateTask", () => {
  it.each([
    ["missing", {}],
    ["empty", { title: "" }],
    ["only whitespace", { title: " \t\n " }],
    ["not a string", { title: 42 }],
  ])("AC-001.4 rejects a title that is %s", (_name, body) => {
    expect(validateTask(body)).toEqual({ title: "Enter a title." });
  });

  it("AC-001.4 rejects a title longer than 200 characters and accepts exactly 200", () => {
    expect(validateTask({ title: "x".repeat(201) })).toEqual({ title: "The title can be at most 200 characters." });
    expect(validateTask({ title: "x".repeat(200) })).toEqual({});
    expect(validateTask({ title: "x" })).toEqual({});
  });

  it("AC-001.4 counts code points, not UTF-16 units", () => {
    expect(validateTask({ title: "😀".repeat(200) })).toEqual({});
    expect(validateTask({ title: "😀".repeat(201) })).toEqual({ title: "The title can be at most 200 characters." });
  });

  it.each(["2026-02-30", "2026-13-01", "2026-00-10", "2025-02-29", "24.12.2026", "2026-1-1", "tomorrow", "0000-01-01", "2026-12-24x"])(
    "AC-001.4 rejects the due date %s",
    (due_date) => {
      expect(validateTask({ title: "Buy milk", due_date })).toEqual({
        due_date: "Enter a real date as YYYY-MM-DD, for example 2026-12-24.",
      });
    },
  );

  it.each(["2026-12-24", "2024-02-29", "2000-02-29", "1999-01-01", "0001-01-01", "9999-12-31", "", null, undefined])(
    "AC-001.4 accepts the due date %s",
    (due_date) => {
      expect(validateTask({ title: "Buy milk", due_date })).toEqual({});
    },
  );

  it("AC-001.4 reports both fields at once", () => {
    expect(Object.keys(validateTask({ title: "", due_date: "nope" })).sort()).toEqual(["due_date", "title"]);
  });
});
