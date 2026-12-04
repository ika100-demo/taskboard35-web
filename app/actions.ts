"use server";

import { createTask } from "@/lib/tasks/client";
import type { FormState, FormValues } from "@/lib/tasks/form-state";
import { CREATE_FAILED, LIMIT_REACHED, STORE_UNAVAILABLE } from "@/lib/tasks/messages";
import { validateTask } from "@/lib/tasks/validate";

export async function createTaskAction(prev: FormState, formData: FormData): Promise<FormState> {
  const rawTitle = formData.get("title");
  const rawDue = formData.get("due_date");
  const title = typeof rawTitle === "string" ? rawTitle : null;
  const due = typeof rawDue === "string" ? rawDue : "";
  const values: FormValues = { title: title ?? "", due_date: due };
  const base = { seq: prev.seq + 1, values, fields: {}, form: null, created: null, added: prev.added };

  const errors = validateTask({ ...(title !== null && { title }), due_date: due });
  if (Object.keys(errors).length > 0) return { ...base, fields: errors };

  const result = await createTask({ title: values.title, due_date: due === "" ? null : due });
  switch (result.kind) {
    case "created":
      return {
        ...base,
        values: { title: "", due_date: "" },
        created: result.task,
        added: [...prev.added, result.task],
      };
    case "invalid":
      return { ...base, fields: result.fields };
    case "limit":
      return { ...base, form: LIMIT_REACHED };
    case "unavailable":
      return { ...base, form: STORE_UNAVAILABLE };
    default:
      return { ...base, form: CREATE_FAILED };
  }
}
