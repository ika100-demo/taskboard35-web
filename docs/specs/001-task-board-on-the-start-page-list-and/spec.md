---
spec_id: 001-task-board-on-the-start-page-list-and
title: Task board on the start page (list and create form)
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard35-gitops:001-persistent-tasks-in-postgres-viewed-and
---

# 001 — Task board on the start page (list and create form)

## Problem

The Task API keeps tasks in its memory, so every restart or redeploy empties the board and each running instance has its own tasks; nobody can rely on what they recorded. Tasks can only be seen and created by calling the API directly, and the freshly created website shows nothing of the board. This feature keeps tasks in a Postgres database that belongs to the system, so they survive restarts and are the same for every instance, and lets people see and create tasks in the web UI.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-viewed-and` in `ika100-demo/taskboard35-gitops` for `taskboard35-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given tasks exist, when a person opens the start page of the web UI without signing in, then it lists every task, oldest first, each with its title and its due date as `YYYY-MM-DD` or the text "No due date"; given no task exists, the page shows "No tasks yet".
- **AC-001.5** Given the start page of the web UI, opened without signing in, when a person enters the title "Buy milk" and the due date 2026-12-24 in the create form (the due date field may be left empty) and submits it, then the task appears at the end of the list on the page, the form is emptied, and `GET /tasks` of the Task API contains the task with the same title and due date.
- **AC-001.6** Given the create form, when a person submits a title that is empty, only whitespace or longer than 200 characters, or a due date that is not a valid calendar date, then a message next to the offending field explains the problem, the entered values stay in the form, and no task is created.
- **AC-001.7** Given the Task API is unreachable or answers with an error (including `503` from AC-001.3 or `409` when the limit of 1000 tasks is reached), when a person opens the start page or submits the create form, then the page shows a readable message ("Tasks could not be loaded. Please try again later." when loading, or the reason, such as "The task limit of 1000 is reached.", when creating), keeps the entered values, and shows no error trace.

### Contract

The Task API (`taskboard35-api`) is the provider; the web UI (`taskboard35-web`) calls it from its server over
`API_URL` (in the cluster `http://taskboard35-api`). No authentication on any endpoint (non-goal). JSON bodies,
`Content-Type: application/json`.

### `GET /tasks`

- `200` JSON array of `{"id": int, "title": str, "due_date": str | null}`: every task, ordered by `id` ascending
  (oldest first), no pagination. `due_date` is `YYYY-MM-DD` or `null`.
- `503` `{"detail": "Task store unavailable"}` when the database cannot be reached.

### `POST /tasks`

Request: `{"title": str, "due_date": str | null}`; `due_date` may be absent; other fields are ignored.

- `201` the created task `{"id": int, "title": str, "due_date": str | null}`; `title` and `due_date` exactly as sent.
- `422` validation error, FastAPI format (see Errors); `loc` is `["body", "title"]` or `["body", "due_date"]`.
- `409` `{"detail": "Task limit of 1000 reached"}` when 1000 tasks exist; nothing is stored.
- `503` `{"detail": "Task store unavailable"}` when the database cannot be reached; nothing is stored.

### `GET /ready`, `GET /health` (platform probes, not called by the web UI)

- `/ready`: `200` `{"status": "ready"}` when a database check succeeds, `503` `{"status": "not ready"}` otherwise.
- `/health`: `200` `{"status": "ok"}` while the process runs, independent of the database.

### Rules

```yaml
rules:
  - id: missing
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    provider: taskboard35-api
    consumers: [taskboard35-web]
  - id: string_too_short
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    provider: taskboard35-api
    consumers: [taskboard35-web]
  - id: string_too_long
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    provider: taskboard35-api
    consumers: [taskboard35-web]
```

The rule ids are the FastAPI/pydantic error `type` values the API already answers for these violations, so the
provider's existing `422` body satisfies the contract without a change.

Prose rules no tool checks (both sides implement them):

- `title` must contain at least one non-whitespace character; the API answers `422` with `loc` `["body", "title"]`
  (`type` `value_error`). The web UI checks it before sending.
- `due_date` is absent, `null`, or a string `YYYY-MM-DD` that is a real calendar date (past dates allowed); anything
  else answers `422` with `loc` `["body", "due_date"]`. The web UI sends an empty date field as `null` and checks the
  date before sending.
- `title` is sent exactly as entered, without trimming.

### Errors

```yaml
errors:
  status: 422
  body:
    list: detail
    field: loc
    rule: type
    message: msg
  unlisted:
    message: "The task could not be created. Please try again later."
```

`loc` is a path such as `["body", "title"]`; the field is its last element (a consumer also accepts a plain string
`"title"`). The web UI shows each item's `msg` next to that field.

Other statuses on `POST /tasks`: `409` shows "The task limit of 1000 is reached." at the form; `503` shows "The task
store is unavailable. Please try again later." at the form. Any status the contract does not list, a body that is
not the documented JSON, a refused connection, or a timeout shows the `unlisted` message at the form; the entered
values stay in the form in every case.

On `GET /tasks`, any answer other than `200` with a JSON array (including `503`, a refused connection, the gateway's
`503` when no API instance is ready, or a timeout) shows "Tasks could not be loaded. Please try again later." in
place of the list. No error trace or stack is ever rendered; the web server logs the cause.

### Timeouts

- Web server to API, `GET /tasks`: 5 seconds, no retry; then the load message above.
- Web server to API, `POST /tasks`: 5 seconds, no automatic retry (a retry could create the task twice); then the
  `unlisted` message, values kept.
- API to Postgres: connect timeout 2 seconds and statement timeout 2 seconds, so a request with the database down
  answers `503` within 5 seconds, before the web UI gives up.
- `GET /ready`: its database check is bounded so it answers within 1 second (the probe's timeout).
- When the database comes back, the pool reconnects on the next request; requests and `/ready` succeed again within
  10 seconds without a restart.
- When the API is down or not ready, the web UI stays ready itself and keeps serving the page with the messages
  above.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-viewed-and.json`, from plan `001-persistent-tasks-in-postgres-viewed-and` at `ika100-demo/taskboard35-gitops@009d8ea`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Role |
|---|---|---|---|---|---|---|
| missing | POST /tasks | title | required | True | 422 | consumer |
| string_too_long | POST /tasks | title | max_length | 200 | 422 | consumer |
| string_too_short | POST /tasks | title | min_length | 1 | 422 | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; responses the contract does not list: show "The task could not be created. Please try again later.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `API_URL=http://taskboard35-api`

### Notes for this repo

Fresh template: replace the template's start page content with the board. Read the API's base URL from the
server-side variable `API_URL` (default `http://localhost:8080` for local runs; document it in docs/env-vars.md);
never a `NEXT_PUBLIC_*` variable. Load and create on the server (Server Component plus a Server Action or an
own route handler), so the browser never needs the API (system A8). `/api/ready` does not depend on the API, so
the page can show its error message when the API is down.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API at `API_URL` answers `GET /tasks` with tasks, when a person opens the start page `/` without signing in, then it lists every task in the order the API returns (oldest first), each with its title and its due date as `YYYY-MM-DD` or the text "No due date"; given the API answers `[]`, the page shows "No tasks yet" (system AC-001.4)
- **AC-001.2** Given the start page, when a person enters the title "Buy milk" and the due date 2026-12-24 (or leaves the due date empty) and submits, then the web server sends `POST /tasks` to `API_URL` with `{"title": "Buy milk", "due_date": "2026-12-24"}` (or `"due_date": null`), and on `201` the task appears at the end of the list and the form is emptied (system AC-001.5)
- **AC-001.3** Given the start page in a browser, when it loads the list and submits the form, then the browser sends requests only to the web UI's own origin and none to the Task API's address (system AC-001.4, AC-001.5)
- **AC-001.4** Given the create form, when a person submits a title that is missing, empty, only whitespace or longer than 200 characters, or a due date that is not a valid calendar date `YYYY-MM-DD`, then a message next to that field explains the problem, the entered values stay in the form, and no `POST /tasks` is sent (system AC-001.6)
- **AC-001.5** Given the Task API answers `POST /tasks` with `422` and a `detail` list, when the form is submitted, then each item's `msg` is shown next to the field named by the last element of its `loc` (`title` or `due_date`) and the entered values stay in the form (system AC-001.6)
- **AC-001.6** Given the Task API is unreachable, answers after more than 5 seconds, or answers `GET /tasks` with any status other than `200`, when a person opens the start page, then the page shows "Tasks could not be loaded. Please try again later." and no error trace (system AC-001.7)
- **AC-001.7** Given the form was submitted, when the Task API answers `409` the page shows "The task limit of 1000 is reached.", when it answers `503` it shows "The task store is unavailable. Please try again later.", and when it is unreachable, answers after more than 5 seconds or answers a status the contract does not list it shows "The task could not be created. Please try again later."; in each case the entered values stay in the form and no error trace is shown (system AC-001.7)
- **AC-001.8** Given the deployed dev instance, when the smoke test opens the start page, then it shows either a task list or "No tasks yet"; and when the writing smoke test creates a task titled `smoke-<uuid>` through the form, then it appears in the list (system AC-001.4, AC-001.5)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-04 created from the system plan, with its criteria (spec 147)
- 2026-12-04 approved
- 2026-12-04 building
- 2026-12-04 done
