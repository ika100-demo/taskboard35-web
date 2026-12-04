"use client";

import { useActionState, useEffect } from "react";

import type { ListResult } from "@/lib/tasks/client";
import { initialFormState, type FormState } from "@/lib/tasks/form-state";
import { added } from "@/lib/tasks/messages";

import { AlertIcon } from "./icons";
import { TaskList } from "./task-list";

export interface TaskBoardProps {
  initial: ListResult;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}

export function TaskBoard({ initial, action }: TaskBoardProps) {
  const [state, formAction, pending] = useActionState(action, initialFormState);

  useEffect(() => {
    if (state.seq === 0) return;
    const id = state.created
      ? "title"
      : state.fields.title
        ? "title"
        : state.fields.due_date
          ? "due_date"
          : state.form
            ? "form-message"
            : null;
    if (id) document.getElementById(id)?.focus();
  }, [state]);

  const titleDescribedBy = state.fields.title ? "title-error" : undefined;
  const dueDescribedBy = state.fields.due_date ? "due_date-hint due_date-error" : "due_date-hint";

  return (
    <>
      <section className="section" aria-labelledby="add-task-title">
        <div className="section-head">
          <h2 id="add-task-title" className="section-title">
            Add a task
          </h2>
        </div>
        <form
          noValidate
          key={state.seq}
          action={formAction}
          onSubmit={(event) => {
            if (pending) event.preventDefault();
          }}
        >
          <div>
            <label htmlFor="title">Title</label>
            <input
              id="title"
              name="title"
              type="text"
              defaultValue={state.values.title}
              aria-invalid={state.fields.title ? "true" : undefined}
              aria-describedby={titleDescribedBy}
            />
            {state.fields.title && (
              <p id="title-error" role="alert">
                <AlertIcon /> {state.fields.title}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="due_date">Due date (optional)</label>
            <input
              id="due_date"
              name="due_date"
              type="text"
              inputMode="numeric"
              defaultValue={state.values.due_date}
              aria-invalid={state.fields.due_date ? "true" : undefined}
              aria-describedby={dueDescribedBy}
            />
            <p id="due_date-hint">Format: YYYY-MM-DD, for example 2026-12-24</p>
            {state.fields.due_date && (
              <p id="due_date-error" role="alert">
                <AlertIcon /> {state.fields.due_date}
              </p>
            )}
          </div>
          {state.form && (
            <p id="form-message" role="alert" tabIndex={-1}>
              <AlertIcon /> {state.form}
            </p>
          )}
          <button type="submit" className="btn btn-primary" aria-disabled={pending ? "true" : undefined}>
            {pending ? "Adding…" : "Add task"}
          </button>
        </form>
        <p id="form-status" role="status">
          {state.created ? added(state.created.title) : ""}
        </p>
      </section>
      <section className="section" aria-labelledby="tasks-title">
        <div className="section-head">
          <h2 id="tasks-title" className="section-title">
            Tasks
          </h2>
        </div>
        <TaskList initial={initial} added={state.added} />
      </section>
    </>
  );
}
