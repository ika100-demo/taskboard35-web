import type { Task } from "./client";

export interface FormValues {
  title: string;
  due_date: string;
}

export interface FormState {
  seq: number;
  values: FormValues;
  fields: { title?: string; due_date?: string };
  form: string | null;
  created: Task | null;
  added: Task[];
}

export const initialFormState: FormState = {
  seq: 0,
  values: { title: "", due_date: "" },
  fields: {},
  form: null,
  created: null,
  added: [],
};
