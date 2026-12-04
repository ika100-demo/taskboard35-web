# Verification — 001 Task board on the start page (list and create form)

**Result:** pass
**Commit:** 6863d63 · **Base:** 894ecf4 · **Trace:** 8/8 criteria named by tests

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-board.test.tsx` "AC-001.1 lists every task in the given order…", "…shows No tasks yet for an empty list", "…the start page loads the tasks from the API on the server", "…shows No tasks yet when the API answers []"; `tests/tasks-client.test.ts` "AC-001.1 calls GET API_URL/tasks … keeps the order returned" | `lib/tasks/client.ts:54`, `app/_components/task-list.tsx:17-27`, `app/page.tsx:9` | Asserts exact row text in order (`First2026-12-24`, `SecondNo due date`, …), the URL `http://api.test/tasks`, `<time>` value and "No tasks yet". |
| AC-001.2 | met | `tests/task-board.test.tsx` "AC-001.2 appends the new task at the end, empties the form…", "…empty due date is sent as null…"; `tests/tasks-action.test.ts` "AC-001.2 sends POST /tasks with the typed values…"; `tests/tasks-client.test.ts` "AC-001.2 posts the title as typed…" | `app/actions.ts:19-27`, `lib/tasks/client.ts:81-90`, `app/_components/task-list.tsx:17`, `app/_components/task-board.tsx:47,59,76` | Asserts URL, method `POST`, parsed body `{"title":"Buy milk","due_date":"2026-12-24"}` / `null`, task last in list, both inputs `""`. |
| AC-001.3 | met | `e2e/task-board-origins.spec.ts` "AC-001.3 the browser sends requests only to the web UI's own origin" | `app/page.tsx:9` (server load), `app/_components/task-board.tsx:48` (Server Action), `lib/tasks/client.ts:22-25` (server-only `API_URL`) | Records every request across load and submit; asserts no foreign origin and no `localhost:8080`/`taskboard35-api` URL. Runs under `devbox run e2e` (not part of `ci`). |
| AC-001.4 | met | `tests/tasks-validate.test.ts` (all "AC-001.4 …"); `tests/tasks-action.test.ts` "AC-001.4 %s: message at the field, values kept, no POST"; `tests/task-board.test.tsx` "AC-001.4 %s: message next to the field, values stay, no request" | `lib/tasks/validate.ts:24-39`, `app/actions.ts:16-17`, `app/_components/task-board.tsx:63-85` | Missing, empty, whitespace, 201 chars, impossible and malformed dates; exact messages, `fetch` not called, values equal the typed input, message `#<field>-error` linked by `aria-describedby`. |
| AC-001.5 | met | `tests/task-board.test.tsx` "AC-001.5 shows each msg next to its field and keeps the values"; `tests/tasks-action.test.ts` "AC-001.5 …"; `tests/tasks-client.test.ts` "AC-001.5 maps each detail item to the last element of loc…" | `lib/tasks/client.ts:64-79,92-95`, `app/actions.ts:28-29`, `app/_components/task-board.tsx:63-85` | API `msg` texts shown verbatim in `#title-error` / `#due_date-error`; values kept. |
| AC-001.6 | met | `tests/task-board.test.tsx` "AC-001.6 the board shows the load message…", "AC-001.6 the start page with the API %s shows the message and no trace" (503, 500, refused), "…answers after more than 5 seconds"; `tests/tasks-client.test.ts` "AC-001.6 …" (statuses, non-array 200, refused, 5 s no retry) | `lib/tasks/client.ts:34-62`, `app/_components/task-list.tsx:10-16` | Exact message asserted; page text checked free of `ECONNREFUSED`, `TypeError`, `503`, stack frames. |
| AC-001.7 | met | `tests/task-board.test.tsx` "AC-001.7 API %s shows the message, keeps the values, no trace" (409, 503, 500, refused), "AC-001.7 a timeout after more than 5 seconds…"; `tests/tasks-action.test.ts` "AC-001.7 …"; `tests/tasks-client.test.ts` "AC-001.7 …" | `lib/tasks/client.ts:87-103`, `app/actions.ts:30-35`, `app/_components/task-board.tsx:87-91` | All three exact texts asserted; values kept; no trace text. |
| AC-001.8 | met | `e2e/task-board-smoke.spec.ts` "AC-001.8 the start page shows a task list or No tasks yet @smoke", "AC-001.8 a task created through the form appears in the list @smoke @writes" | `app/page.tsx:8-19`, `app/_components/task-board.tsx` | Skips without `SMOKE_BASE_URL`; writing test uses `smoke-<uuid>` and is tagged `@writes`. |

## Non-goals

The spec lists none. No authentication, no `NEXT_PUBLIC_*` variable, no `revalidatePath`. `app/layout.tsx`, `SiteHeader` and `SiteFooter` are untouched; the header/footer CSS is unchanged. ✔

Note: the new CSS uses bare element selectors (`form`, `label`, `input[type="text"]`, `[aria-disabled="true"]`) in `app/globals.css`; today only the board renders such elements, so no template layout is affected, but scoping them to `.section` would be safer later.

## Deviations from the plan

- Acceptance test files (`tests/task-board.test.tsx`, `tests/tasks-action.test.ts`, `tests/tasks-client.test.ts`, `tests/tasks-validate.test.ts`, `e2e/task-board-origins.spec.ts`, `e2e/task-board-smoke.spec.ts`) are in no task's `files`; acceptable, they are the red-first acceptance tests the build writes before the tasks (design.md "Notes for the testers").
- `contract/001-persistent-tasks-in-postgres-viewed-and.json`, `docs/backlog.md` and the spec documents are in no task's `files`; acceptable, generated by `/component:spec --from-plan`, `cplat spec index` and the plan step.
- All four tasks have `done: true`. ✔
- `ux.md`: every screen element and state is present (form, hint, field/form messages, status line, "Adding…" pending, list/empty/load-error). The departure that `TaskBoard` holds both form and list is documented in design.md; acceptable.

## Contract

`lib/tasks/client.ts` matches design.md: signatures, `API_TIMEOUT_MS = 5000`, `cache: "no-store"`, trailing-slash stripping, 422 mapping (array-last or string `loc`, first msg per field), 409/503/other mapping, never throws. Texts in `lib/tasks/messages.ts` match design.md "Other texts" and ux.md States. `tests/contract/adapter.ts` is wired to `validateTask` and `TaskBoard`. ✔

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
