---
spec_id: 001-task-board-on-the-start-page-list-and
spec_hash: 447788f74e65
---

# UX — 001 Task board on the start page (list and create form)

The board replaces the template's start page content at `/`. It is one screen: a create form above the task list. The header, footer, skip link and `<main id="main-content">` from `app/layout.tsx` stay as they are. The page loads the list on the server and the form submits to the server, so the browser only ever talks to the web UI's own origin.

The spec has no stories, so the flows below are grouped by what a person wants to do.

## Flows

### F1 — See the tasks

1. The person opens `/` without signing in. The server asks `GET /tasks` at `API_URL` and renders the page. The browser requests only the page's own origin. (AC-001.1, AC-001.3)
2. If the API answers with tasks, the list shows every task in the order the API returns them (oldest first). Each task shows its title and its due date as `YYYY-MM-DD`, or "No due date". (AC-001.1)
3. If the API answers `[]`, the list area shows "No tasks yet". (AC-001.1)
4. If the API is unreachable, takes more than 5 seconds, or answers anything other than `200` with a JSON array, the list area shows "Tasks could not be loaded. Please try again later." The rest of the page, including the form, still renders. (AC-001.6)
5. The smoke test opens `/` and finds either the task list or "No tasks yet". (AC-001.8)

### F2 — Create a task

1. The person types a title in "Title" and, if they want one, a due date in "Due date (optional)" as `YYYY-MM-DD`. (AC-001.2)
2. The person presses "Add task" or presses Enter in a field. The button changes to "Adding…" and is disabled until the answer comes back. The form posts to the web UI's own origin (Server Action). (AC-001.2, AC-001.3)
3. The server checks the values before it sends anything (see F3). If they are valid, it sends `POST /tasks` with the title exactly as typed and the due date, or `null` when the field is empty. (AC-001.2)
4. On `201`, the new task appears at the end of the list. If the list said "No tasks yet", that text is replaced by a one-item list. Both fields are emptied, a status line reads `Task "<title>" added.` and focus returns to "Title". (AC-001.2)
5. The writing smoke test fills in the title `smoke-<uuid>`, submits, and finds it in the list. (AC-001.8)

### F3 — Fix invalid input

1. The person submits with a missing, empty or whitespace-only title, a title longer than 200 characters, or a due date that is not a real calendar date as `YYYY-MM-DD`. (AC-001.4)
2. No `POST /tasks` is sent. A message appears under each field that has a problem (texts in States). Both fields keep what the person typed, and focus moves to the first field with a problem. (AC-001.4)
3. If the values pass the web UI's checks but the API answers `422` with a `detail` list, the page shows each item's `msg` under the field named by the last element of its `loc` (`title` or `due_date`). The values stay, and focus moves to the first field with a message. (AC-001.5)
4. The person corrects the field and submits again, which continues at F2 step 2. On the next submit, messages for fields that are now valid go away. (AC-001.4, AC-001.5)

### F4 — Creating fails

1. The person submits valid values, and the API answers `409` or `503`, does not answer within 5 seconds, cannot be reached, or answers with a status the contract does not list. (AC-001.7)
2. A form-level message appears above the "Add task" button. The text depends on the cause (see States). Both fields keep their values, no error trace is shown, and focus moves to the message. (AC-001.7)
3. The person can submit again later, which continues at F2 step 2. Nothing retries automatically. (AC-001.7)

## Screens

### S1 — Task board (start page)

- **Route:** `/` (`app/page.tsx`, a Server Component; the form is a small client component only where it needs pending state and focus handling)
- **Purpose:** see every task and add a new one.
- **Criteria:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8

Elements, in reading and tab order:

1. Site header (reused `SiteHeader`, unchanged).
2. `<main id="main-content">`, which contains:
   1. Page heading `h1` "Task board" (class `hero-title` or `section-title`), with the lead line "See every task and add new ones." (`lead`).
   2. Section "Add a task" (`section`, heading `h2` with `section-title`), holding the form (`<form noValidate>`, so the page's own messages are shown instead of browser bubbles):
      - Label "Title", then a text input `name="title"`. It has no `maxLength` attribute, so a title over 200 characters reaches the check and gets a message instead of being cut off silently. The field message goes under the input.
      - Label "Due date (optional)", then a text input `name="due_date"` with the hint "Format: YYYY-MM-DD, for example 2026-12-24" under the label, and `inputMode="numeric"`. The field message goes under the input.
      - A form message area (empty unless F4 applies).
      - A status line (empty unless a task was just added).
      - The button "Add task" (`btn btn-primary`, `type="submit"`).
   3. Section "Tasks" (`section`, heading `h2` with `section-title`), holding one of:
      - an ordered list `<ol>` of tasks, one `<li>` each: the title in strong text, then the due date in a `<time dateTime="YYYY-MM-DD">` showing `YYYY-MM-DD`, or "No due date" in muted text;
      - the empty text "No tasks yet" (`state`-style paragraph);
      - the load error "Tasks could not be loaded. Please try again later." (`state`-style, `role="alert"`).
3. Site footer (reused `SiteFooter`, unchanged).

Reused: `SiteHeader`, `SiteFooter`, the layout's skip link and container, and the CSS classes `section`, `section-head`, `section-title`, `lead`, `btn`, `btn-primary` and `state`. The template's hero, its "What's included" grid (`FeatureCard`) and its "Get started" steps are removed from `/`. New styles (field, field message, task row) use the existing design tokens in `app/globals.css`.

```
+------------------------------------------------------+
| [T] taskboard35-web            Health  Ready  Metrics |
+------------------------------------------------------+
| Task board                                     (h1)  |
| See every task and add new ones.                     |
|                                                      |
| Add a task                                     (h2)  |
| Title                                                |
| [______________________________________________]     |
|   ! Enter a title.                (field message)    |
| Due date (optional)                                  |
| Format: YYYY-MM-DD, for example 2026-12-24           |
| [______________]                                     |
|   ! Enter a real date as YYYY-MM-DD.                 |
| ! The task limit of 1000 is reached. (form message)  |
| [ Add task ]                                         |
|                                                      |
| Tasks                                          (h2)  |
| 1. Buy milk                        2026-12-24        |
| 2. Call the plumber                No due date       |
+------------------------------------------------------+
| footer                                               |
+------------------------------------------------------+
```

The field type for "Due date" is a text input on purpose. A native `type="date"` picker never lets an invalid string through, so a person could not see the AC-001.4 date message. The picker also shows the date in the browser's locale, while the spec requires `YYYY-MM-DD` throughout.

## States

### S1 — Task list area

| State | What the person sees |
|---|---|
| Success, tasks | Ordered list. Each row shows the title and then `YYYY-MM-DD` or "No due date". (AC-001.1) |
| Empty | "No tasks yet" (AC-001.1) |
| Loading | No spinner, because the server renders the list before the page is sent. While the page is being fetched, the browser's own loading indicator shows, and nothing half-loaded appears. (AC-001.1) |
| Error | "Tasks could not be loaded. Please try again later." in place of the list. The form stays usable. No error trace, status code or API address is shown. (AC-001.6) |

### S1 — Create form

| State | What the person sees |
|---|---|
| Empty (initial) | Both fields empty, no messages, button "Add task". |
| Loading (submitting) | Button reads "Adding…" and is disabled (`aria-disabled`, so it is not submitted twice). The fields keep their values. (AC-001.2) |
| Success | The fields are emptied. The status line reads `Task "<title>" added.` and the task is the last row of the list. (AC-001.2) |
| Error: title missing, empty or only whitespace | Under "Title": "Enter a title." (AC-001.4) |
| Error: title over 200 characters | Under "Title": "The title can be at most 200 characters." (AC-001.4) |
| Error: due date invalid | Under "Due date": "Enter a real date as YYYY-MM-DD, for example 2026-12-24." (AC-001.4) |
| Error: API `422` | Under each named field: the API's `msg`, shown as it comes. (AC-001.5) |
| Error: API `409` | Form message: "The task limit of 1000 is reached." (AC-001.7) |
| Error: API `503` | Form message: "The task store is unavailable. Please try again later." (AC-001.7) |
| Error: unreachable, timeout, unlisted status or a body that is not the documented JSON | Form message: "The task could not be created. Please try again later." (AC-001.7) |

In every error state, both fields keep what the person typed, the title is kept exactly including its spaces, and no stack or trace is rendered. Field messages and the form message do not appear together for one submit. Field messages come from the web UI's checks or a `422`; the form message comes from the other answers.

## Accessibility

- **Headings:** one `h1` "Task board", then `h2` "Add a task" and `h2` "Tasks". No levels are skipped.
- **Keyboard order:** skip link, header brand, header nav (Health, Ready, Metrics), "Title", "Due date (optional)", "Add task", then the task list (not focusable, read in order), then the footer. Enter in either field submits the form. The order of the list follows the DOM, so no `tabindex` greater than 0 is used.
- **Focus after each action:**
  - When the page loads, focus is not moved (the browser default).
  - After a successful create, focus goes to "Title" so the next task can be typed right away.
  - After a field error (web UI check or `422`), focus goes to the first field that has a message.
  - After a form-level error (`409`, `503`, unlisted), focus goes to the form message (`tabindex="-1"`).
- **Labels:** every input has a visible `<label for>`: "Title", and "Due date (optional)". The format hint is linked with `aria-describedby`. A field with a message gets `aria-invalid="true"`, and its message is added to its `aria-describedby`. The button text "Add task" is its accessible name, and while pending it reads "Adding…".
- **Live regions:** field messages and the form message are rendered with `role="alert"`, and the load error with `role="alert"`. The success status line is `role="status"` (polite).
- **Colour-independent messages:** every error is shown as text, and the field and form messages start with a warning icon (`aria-hidden`) as well as the error colour. "No due date" is written out, not shown only through a muted colour. Invalid fields also get a thicker border, not just a red one.
- **Lists:** tasks are an `<ol>`, so screen readers announce the count and position. The due date uses `<time dateTime>`.
- Text and borders keep at least 4.5:1 contrast (3:1 for borders) in the light and dark themes, using the existing tokens.
