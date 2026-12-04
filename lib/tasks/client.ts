import { logger } from "@/lib/logger";

export const API_TIMEOUT_MS = 5000;

export interface Task {
  id: number;
  title: string;
  due_date: string | null;
}

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };

export type CreateResult =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: { title?: string; due_date?: string } }
  | { kind: "limit" }
  | { kind: "unavailable" }
  | { kind: "failed" };

type Answer = { status: number; body: unknown };

function baseUrl(): string {
  const raw = process.env.API_URL || "http://localhost:8080";
  return raw.replace(/\/+$/, "");
}

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "number" && typeof v.title === "string" && (v.due_date === null || typeof v.due_date === "string");
}

/** One request with a 5 s limit covering headers and body; null when it failed. Never throws. */
async function request(op: string, init: RequestInit): Promise<Answer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(`${baseUrl()}/tasks`, { ...init, cache: "no-store", signal: controller.signal });
    let body: unknown = undefined;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    return { status: res.status, body };
  } catch (error) {
    logger.warn("task api request failed", { op, error: error instanceof Error ? error.message : String(error) });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function listTasks(): Promise<ListResult> {
  const answer = await request("list", { method: "GET" });
  if (!answer) return { ok: false };
  if (answer.status === 200 && Array.isArray(answer.body) && answer.body.every(isTask)) {
    return { ok: true, tasks: answer.body };
  }
  logger.warn("task api request failed", { op: "list", status: answer.status });
  return { ok: false };
}

function invalidFields(body: unknown): { title?: string; due_date?: string } | null {
  if (typeof body !== "object" || body === null) return null;
  const detail = (body as { detail?: unknown }).detail;
  if (!Array.isArray(detail)) return null;
  const fields: { title?: string; due_date?: string } = {};
  for (const item of detail) {
    if (typeof item !== "object" || item === null) continue;
    const { loc, msg } = item as { loc?: unknown; msg?: unknown };
    if (typeof msg !== "string") continue;
    const field: unknown = Array.isArray(loc) ? loc[loc.length - 1] : loc;
    if ((field === "title" || field === "due_date") && fields[field] === undefined) {
      fields[field] = msg;
    }
  }
  return fields.title !== undefined || fields.due_date !== undefined ? fields : null;
}

export async function createTask(input: { title: string; due_date: string | null }): Promise<CreateResult> {
  const answer = await request("create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: input.title, due_date: input.due_date }),
  });
  if (!answer) return { kind: "failed" };
  switch (answer.status) {
    case 201:
      if (isTask(answer.body)) return { kind: "created", task: answer.body };
      break;
    case 422: {
      const fields = invalidFields(answer.body);
      if (fields) return { kind: "invalid", fields };
      break;
    }
    case 409:
      return { kind: "limit" };
    case 503:
      return { kind: "unavailable" };
  }
  logger.warn("task api request failed", { op: "create", status: answer.status });
  return { kind: "failed" };
}
