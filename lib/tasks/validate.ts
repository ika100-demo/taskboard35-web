import {
  DUE_DATE_INVALID,
  TITLE_REQUIRED,
  TITLE_TOO_LONG,
} from "./messages";

export type TaskFieldErrors = { title?: string; due_date?: string };

const TITLE_MAX = 200;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isRealDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1];
}

export function validateTask(body: Record<string, unknown>): TaskFieldErrors {
  const errors: TaskFieldErrors = {};
  const title = body.title;
  if (typeof title !== "string" || title.trim() === "") {
    errors.title = TITLE_REQUIRED;
  } else if ([...title].length > TITLE_MAX) {
    errors.title = TITLE_TOO_LONG;
  }
  const due = body.due_date;
  if (due !== undefined && due !== null && due !== "") {
    if (typeof due !== "string" || !isRealDate(due)) {
      errors.due_date = DUE_DATE_INVALID;
    }
  }
  return errors;
}
