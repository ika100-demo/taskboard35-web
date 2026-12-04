# Design — 001 Task board on the start page (list and create form)

## Decisions

- **Server-only access to the Task API.** `app/page.tsx` (async Server Component) loads the list through `lib/tasks/client.ts`; the form submits a Server Action (`app/actions.ts`) that validates and calls `POST /tasks`. The browser only ever talks to the web UI's own origin (AC-001.3). `API_URL` is read on the server at call time, default `http://localhost:8080`; there is no `NEXT_PUBLIC_*` variable. This follows the spec's "Notes for this repo" and system A8; no ADR, because the system plan already decided it.
- **The page is dynamic** (`export const dynamic = "force-dynamic"`), so `next build` never calls the API and every request shows the current list.
- **New tasks are appended on the client from the action's answer, without a refetch.** The action state collects the tasks created in this page view (`added`); the list shows `initial.tasks` followed by `added` (AC-001.2). Not `revalidatePath("/")`: it throws outside a Next request, so the page and the form could not be tested with Vitest, and the action result is all the spec asks for. Consequence: tasks other people add show up on the next page load.
- **Departs from the UX note "the form is a small client component only where it needs pending state and focus handling"**: the client component `TaskBoard` holds the form and the list, because the list has to show tasks the form just created. `TaskList` itself has no hooks and no state.
- **Uncontrolled inputs, re-mounted per submit.** Every submit increments `state.seq`; the `<form>` has `key={state.seq}` and its inputs `defaultValue={state.values.*}`. This keeps the values exactly as typed after an error (AC-001.4, AC-001.5, AC-001.7), empties them after a create (AC-001.2), and makes React 19's automatic form reset harmless.
- **Timeouts use `setTimeout` + `AbortController` (5000 ms, constant `API_TIMEOUT_MS`), not `AbortSignal.timeout`**, so Vitest fake timers can drive the 5 s cases (AC-001.6, AC-001.7). No retry on either call.
- **Validation runs on the server, in the action, before any `POST`** (AC-001.4), with one pure function `validateTask` that the contract check calls too. The title length counts Unicode code points (`[...title].length`), as pydantic does.
- `/api/ready` stays independent of the API, so the page keeps rendering its messages when the API is down.
- No new packages, no ADR, no gitops change: `API_URL=http://taskboard35-api` is wired by the system plan.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/messages.ts` | every user-visible text of the board (constants) | new |
| `lib/tasks/validate.ts` | `validateTask(body)`: title and due date rules | new |
| `lib/tasks/client.ts` | `listTasks()`, `createTask()`: fetch to `API_URL`, timeout, response mapping, logging of causes | new |
| `lib/tasks/form-state.ts` | `FormState` type and `initialFormState` | new |
| `app/actions.ts` | `"use server"` `createTaskAction(prev, formData)` | new |
| `app/_components/task-board.tsx` | `"use client"`: form (pending state, messages, focus) + list | new |
| `app/_components/task-list.tsx` | renders the list / empty / load-error state | new |
| `app/_components/icons.tsx` | adds `AlertIcon`; template icons removed | changed |
| `app/page.tsx` | async Server Component: heading, `listTasks()`, `<TaskBoard>` | changed |
| `app/_components/feature-card.tsx` | template card, no longer used | deleted |
| `app/globals.css` | field, field message, form message, task row styles | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskBoard` | changed |
| `docs/env-vars.md` | documents `API_URL` | changed |

## Contract

### Upstream (Task API, from the spec, binding)

`GET {API_URL}/tasks` and `POST {API_URL}/tasks` exactly as in the spec's System context. `API_URL` has trailing slashes stripped before `/tasks` is appended. Both requests: `cache: "no-store"`, 5000 ms timeout, no retry. `POST` sends `Content-Type: application/json`, body `{"title": <as typed>, "due_date": "<YYYY-MM-DD>" | null}`.

### `lib/tasks/client.ts`

```ts
export const API_TIMEOUT_MS = 5000;
export interface Task { id: number; title: string; due_date: string | null }
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { kind: "created"; task: Task }                                   // 201 with a valid Task body
  | { kind: "invalid"; fields: { title?: string; due_date?: string } } // 422 with ≥1 usable detail item
  | { kind: "limit" }                                                  // 409
  | { kind: "unavailable" }                                            // 503
  | { kind: "failed" };                                                // anything else
export function listTasks(): Promise<ListResult>;
export function createTask(input: { title: string; due_date: string | null }): Promise<CreateResult>;
```

- `listTasks`: `ok: true` only for `200` with a JSON array whose every item has `id: number`, `title: string`, `due_date: string | null`; order kept as returned. Every other answer, a refused connection, a timeout or unparseable JSON is `ok: false` (AC-001.1, AC-001.6).
- `createTask` `422`: `detail` must be an array; for each item the field is the last element of `loc` when it is an array, or `loc` itself when it is a string; only `title` and `due_date` count, the first `msg` per field wins. No usable item, or a body that is not that JSON, is `failed` (AC-001.5, AC-001.7). A `201` whose body is not a valid `Task` is `failed`.
- Never throws. Every non-success logs one line through `@/lib/logger` (`logger.warn("task api request failed", { op: "list" | "create", status?, error? })`); nothing of it reaches the page.

### `lib/tasks/validate.ts`

```ts
export type TaskFieldErrors = { title?: string; due_date?: string };
export function validateTask(body: Record<string, unknown>): TaskFieldErrors; // {} = valid
```

| Input | Field | Message (`lib/tasks/messages.ts`) |
|---|---|---|
| `title` absent, not a string, `""`, or only whitespace | `title` | `Enter a title.` |
| `title` longer than 200 code points | `title` | `The title can be at most 200 characters.` |
| `due_date` not absent / `null` / `""` and not `^\d{4}-\d{2}-\d{2}$` with year 0001–9999, month 01–12 and a day that exists in that month (leap years) | `due_date` | `Enter a real date as YYYY-MM-DD, for example 2026-12-24.` |

A 200-character title, `"x"` and a past date are valid. The title is never trimmed for sending.

### Other texts (`lib/tasks/messages.ts`)

| Constant | Text |
|---|---|
| `LOAD_ERROR` | `Tasks could not be loaded. Please try again later.` |
| `EMPTY` | `No tasks yet` |
| `NO_DUE_DATE` | `No due date` |
| `LIMIT_REACHED` | `The task limit of 1000 is reached.` |
| `STORE_UNAVAILABLE` | `The task store is unavailable. Please try again later.` |
| `CREATE_FAILED` | `The task could not be created. Please try again later.` |
| `added(title)` | `Task "<title>" added.` |

### `lib/tasks/form-state.ts` and `app/actions.ts`

```ts
export interface FormValues { title: string; due_date: string }   // raw field strings
export interface FormState {
  seq: number;                                   // +1 on every submit
  values: FormValues;                            // what the fields show after this submit
  fields: { title?: string; due_date?: string }; // field messages
  form: string | null;                           // form-level message
  created: Task | null;                          // task created by this submit
  added: Task[];                                 // tasks created in this page view, in order
}
export const initialFormState: FormState; // seq 0, empty values, no messages, added []

// app/actions.ts
"use server";
export async function createTaskAction(prev: FormState, formData: FormData): Promise<FormState>;
```

Action, in order:
1. `title = formData.get("title")`, `due = formData.get("due_date")`; `values` = their raw strings (`""` when absent).
2. `errors = validateTask({ ...(title !== null && { title }), due_date: due })`; any error → `fields: errors`, values kept, no `POST` (AC-001.4).
3. `createTask({ title, due_date: due === "" ? null : due })`, then:
   `created` → values `""`, `created: task`, `added: [...prev.added, task]` (AC-001.2);
   `invalid` → `fields` from the API, values kept (AC-001.5);
   `limit` / `unavailable` / `failed` → `form` = `LIMIT_REACHED` / `STORE_UNAVAILABLE` / `CREATE_FAILED`, values kept (AC-001.7).
   Field messages and the form message never appear together. `prev.added` is always carried over.

### `TaskBoard` and `TaskList` (DOM the tests read)

```ts
// app/_components/task-board.tsx ("use client")
export function TaskBoard(props: {
  initial: ListResult;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}): JSX.Element;
// app/_components/task-list.tsx
export function TaskList(props: { initial: ListResult; added: Task[] }): JSX.Element;
```

- `useActionState(action, initialFormState)`; `<form noValidate key={state.seq} action={formAction}>`.
- Section "Add a task": `<section aria-labelledby="add-task-title">`, `h2#add-task-title`. Inputs `#title` (`name="title"`, `type="text"`, no `maxLength`, label "Title") and `#due_date` (`name="due_date"`, `type="text"`, `inputMode="numeric"`, label "Due date (optional)", hint `#due_date-hint` "Format: YYYY-MM-DD, for example 2026-12-24").
- Field messages: `#title-error`, `#due_date-error`, `role="alert"`, rendered only when present; the field gets `aria-invalid="true"` and the message id in `aria-describedby`.
- Form message: `#form-message`, `role="alert"`, `tabIndex={-1}`, rendered only when present, above the button.
- Status line: `#form-status`, `role="status"`, text `Task "<title>" added.` after a create.
- Button: `type="submit"`, "Add task"; while pending "Adding…" with `aria-disabled="true"`, and a submit while pending is ignored.
- Focus after a submit (effect on `state.seq > 0`): created → `#title`; field message → first field with one; form message → `#form-message`.
- Section "Tasks": `<section aria-labelledby="tasks-title">`, `h2#tasks-title`. `initial.ok` false → `<p className="state" role="alert">` with `LOAD_ERROR` (even if tasks were added). Else `[...initial.tasks, ...added]`: empty → `<p className="state">No tasks yet</p>`; otherwise `<ol>` with one `<li>` per task: `<strong>{title}</strong>` then `<time dateTime={due_date}>{due_date}</time>` or `No due date`.
- No status code, stack, error object or API address is ever rendered (AC-001.6, AC-001.7).

### Page (`app/page.tsx`)

`export const dynamic = "force-dynamic"`; `export default async function HomePage()` renders `<main id="main-content">` with `h1` "Task board", the lead "See every task and add new ones." and `<TaskBoard initial={await listTasks()} action={createTaskAction} />`. A Vitest test renders it with `render(await HomePage())`.

### Notes for the testers

- Unit and component tests stub `fetch` (`vi.stubGlobal`) and `API_URL` (`vi.stubEnv`); the client reads both per call. A timeout case: a fetch stub that rejects on `init.signal`'s `abort`, `vi.useFakeTimers()`, advance past 5000 ms.
- AC-001.3 (e2e): record `page.on("request")` while loading `/` and submitting the form, and assert every URL has the page's origin. No API is needed: with the default `API_URL` unreachable the page shows the load message and the submit the `CREATE_FAILED` message, and the browser still only calls its own origin.
- `tests/page.test.tsx` and `e2e/home.spec.ts` are the template's tests of the old page; plan task t4 rewrites them. Put acceptance tests in new files.

## Data

None in this repo; tasks live behind the Task API.
