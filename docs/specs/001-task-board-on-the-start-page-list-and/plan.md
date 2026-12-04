---
spec_id: 001-task-board-on-the-start-page-list-and
shape: web-nextjs
spec_hash: 447788f74e65
summary: Start page lists the Task API's tasks and creates tasks through a server-side form, with validation and readable errors
tasks:
  - id: t1
    title: Task validation and board messages
    files: [lib/tasks/messages.ts, lib/tasks/validate.ts]
    covers: [AC-001.4]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Server-side Task API client (list, create, timeout, mapping)
    files: [lib/tasks/client.ts, docs/env-vars.md]
    covers: [AC-001.1, AC-001.2, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t3
    title: Create-task Server Action, TaskBoard and TaskList, contract adapter
    files: [lib/tasks/form-state.ts, app/actions.ts, app/_components/task-board.tsx, app/_components/task-list.tsx, app/_components/icons.tsx, tests/contract/adapter.ts]
    covers: [AC-001.1, AC-001.2, AC-001.4, AC-001.5, AC-001.7]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
  - id: t4
    title: Replace the template start page with the task board
    files: [app/page.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.8]
    parallel_safe: true
    depends_on: [t2, t3]
    done: true
---

# Plan — 001 Task board on the start page (list and create form)

Levels: t1, t2 → t3 → t4. The contract is in [design.md](design.md); module names, signatures, ids and texts there are binding.

## t1 — Task validation and board messages

**Files:** lib/tasks/messages.ts, lib/tasks/validate.ts
**Covers:** AC-001.4
**Goal:** one pure validation function used by the Server Action and the contract check, plus every user-visible text of the board as constants.

**Implementation notes:**
- `messages.ts`: the constants of design.md "Other texts" and the three validation messages, plus `added(title)`.
- `validateTask(body: Record<string, unknown>): TaskFieldErrors`: title absent / not a string / empty / whitespace-only → "Enter a title."; more than 200 code points (`[...title].length`) → "The title can be at most 200 characters.".
- Due date: absent, `null` or `""` is valid; else `^\d{4}-\d{2}-\d{2}$`, year 0001–9999, month 01–12, day within the month including leap years; otherwise the date message. No trimming.
- No imports from `next`, React or `node:*`, so the client component bundle and the contract engine can both use it.

**Done when:** the AC-001.4 validation tests that call `validateTask` pass, and the contract check's validation cases (`missing`, `string_too_short`, `string_too_long`) would pass through it.

## t2 — Server-side Task API client (list, create, timeout, mapping)

**Files:** lib/tasks/client.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.2, AC-001.5, AC-001.6, AC-001.7
**Goal:** the only module that talks to the Task API: `listTasks()` and `createTask()` with the result types of design.md.

**Implementation notes:**
- `API_URL` read from `process.env` on every call, default `http://localhost:8080`, trailing slashes stripped.
- `fetch` with `cache: "no-store"` and an `AbortController` aborted by `setTimeout(API_TIMEOUT_MS = 5000)`; clear the timer in `finally`. No retry.
- `listTasks`: `ok: true` only for `200` + JSON array of valid `Task` items (order kept); everything else `ok: false`.
- `createTask`: POST JSON `{title, due_date}`; map `201` (valid Task body) / `422` (detail items, `loc` array-last or plain string, `title`/`due_date` only, first msg per field) / `409` / `503` / anything else to the `CreateResult` kinds.
- Never throw; log each failure with `logger.warn("task api request failed", { op, status?, error? })`.
- `docs/env-vars.md`: add `API_URL` (server-side only, default `http://localhost:8080`, deployed value `http://taskboard35-api` from the system's gitops repo).

**Done when:** the client-level tests for AC-001.1, AC-001.6 (status, refused connection, timeout) and the response mapping of AC-001.2, AC-001.5, AC-001.7 pass.

## t3 — Create-task Server Action, TaskBoard and TaskList, contract adapter

**Files:** lib/tasks/form-state.ts, app/actions.ts, app/_components/task-board.tsx, app/_components/task-list.tsx, app/_components/icons.tsx, tests/contract/adapter.ts
**Covers:** AC-001.1, AC-001.2, AC-001.4, AC-001.5, AC-001.7
**Goal:** the form and the list as one client component driven by a Server Action, exactly per design.md (state shape, element ids, focus, texts).

**Implementation notes:**
- `form-state.ts`: `FormValues`, `FormState`, `initialFormState` (no `"use server"`: that file may only export async functions).
- `app/actions.ts` (`"use server"`): `createTaskAction(prev, formData)` per design.md steps 1–3; carries `prev.added` over; no `next/cache`.
- `task-list.tsx`: load error (`role="alert"`) / "No tasks yet" / `<ol>` with `<strong>` title and `<time dateTime>` or "No due date"; no hooks.
- `task-board.tsx` (`"use client"`): `useActionState`, `<form noValidate key={state.seq}>`, inputs with `defaultValue` from `state.values`, labels, hint, `aria-describedby` / `aria-invalid`, field messages `#title-error` / `#due_date-error`, `#form-message` (`tabIndex={-1}`), `#form-status`, button "Add task" / "Adding…" (`aria-disabled`, ignore submits while pending), focus effect on `seq`; renders `TaskList` with `state.added`. Imports from `lib/tasks/client.ts` are type-only.
- `icons.tsx`: add `AlertIcon` (Lucide "circle-alert", `aria-hidden`) used before every field and form message; keep the existing icons (the old page still imports them until t4).
- `tests/contract/adapter.ts`: `base` → `{ title: "Buy milk", due_date: null }`; `validate` → `validateTask(body)` (drop undefined keys); `showResponse` → stub `fetch` to answer `{status, body}` as JSON, render `<TaskBoard initial={{ ok: true, tasks: [] }} action={createTaskAction} />`, type a valid title, submit, wait for the answer, return `{ fields: { title?: #title-error text, due_date?: #due_date-error text }, form: #form-message text }`.

**Done when:** `tests/contract.test.ts` passes, and the component tests for AC-001.2 (append + emptied form + status), AC-001.4 (no fetch, values kept), AC-001.5 and AC-001.7 that render `TaskBoard` pass.

## t4 — Replace the template start page with the task board

**Files:** app/page.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.8
**Goal:** `/` becomes the board: server-loaded list plus the form, nothing of the template's hero, feature grid or steps left.

**Implementation notes:**
- `app/page.tsx`: `export const dynamic = "force-dynamic"`; async `HomePage` renders `<main id="main-content">`, `h1` "Task board" (`hero-title`), lead "See every task and add new ones.", `<TaskBoard initial={await listTasks()} action={createTaskAction} />`.
- Delete `app/_components/feature-card.tsx` and remove the six template icons from `icons.tsx` (keep the license notice and `AlertIcon`), so no dead code drags the `app/**` coverage.
- `app/globals.css`: field, label, hint, field message, form message, status line and task row styles with the existing tokens; invalid fields get a thicker border, not only a colour; 4.5:1 text and 3:1 border contrast in both themes; no horizontal scroll at 375 px.
- `tests/page.test.tsx`: replace the template assertions with board checks (`render(await HomePage())` with `fetch` stubbed): main landmark id, one `h1` "Task board", `h2`s "Add a task" and "Tasks".
- `e2e/home.spec.ts`: replace the "taskboard35-web" heading and "Check health" link checks with the board heading; keep the landmarks, 404 and phone-width tests.

**Done when:** the page-level acceptance tests for AC-001.1, AC-001.2 and AC-001.6, the e2e test for AC-001.3, and the smoke tests for AC-001.8 (against a dev deployment) pass; `devbox run ci` is green.
