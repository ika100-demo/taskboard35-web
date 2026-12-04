export const LOAD_ERROR = "Tasks could not be loaded. Please try again later.";
export const EMPTY = "No tasks yet";
export const NO_DUE_DATE = "No due date";
export const LIMIT_REACHED = "The task limit of 1000 is reached.";
export const STORE_UNAVAILABLE =
  "The task store is unavailable. Please try again later.";
export const CREATE_FAILED =
  "The task could not be created. Please try again later.";

export const TITLE_REQUIRED = "Enter a title.";
export const TITLE_TOO_LONG = "The title can be at most 200 characters.";
export const DUE_DATE_INVALID =
  "Enter a real date as YYYY-MM-DD, for example 2026-12-24.";

export function added(title: string): string {
  return `Task "${title}" added.`;
}
