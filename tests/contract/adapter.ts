// Project-owned: wires the create-task form to the contract check (tests/contract.test.ts, spec 110).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act, createElement } from "react";
import { expect, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/validate";

const text = (id: string): string | undefined => document.getElementById(id)?.textContent?.trim() || undefined;

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_endpoint, body) => {
    const errors = validateTask(body);
    return Object.fromEntries(Object.entries(errors).filter(([, message]) => message !== undefined)) as Record<string, string>;
  },
  showResponse: async (_endpoint, response) => {
    vi.stubEnv("API_URL", "http://api.test");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(response.body), {
        status: response.status,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      render(createElement(TaskBoard, { initial: { ok: true, tasks: [] }, action: createTaskAction }));
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
      await act(async () => {
        fireEvent.submit(screen.getByRole("button", { name: "Add task" }).closest("form") as HTMLFormElement);
      });
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      await waitFor(() =>
        expect(document.querySelector("#title-error, #due_date-error, #form-message, #form-status:not(:empty)")).not.toBeNull(),
      );
      const fields: Record<string, string> = {};
      const title = text("title-error");
      const due = text("due_date-error");
      if (title) fields.title = title;
      if (due) fields.due_date = due;
      return { fields, form: text("form-message") };
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  },
};
