import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

test("AC-001.8 the start page shows a task list or No tasks yet @smoke", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Task board" })).toBeVisible();
  const section = page.getByRole("region", { name: "Tasks" });
  await expect(section.getByRole("listitem").first().or(section.getByText("No tasks yet"))).toBeVisible();
});

test("AC-001.8 a task created through the form appears in the list @smoke @writes", async ({ page }) => {
  const title = `smoke-${randomUUID()}`;
  await page.goto("/");
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("region", { name: "Tasks" }).getByText(title)).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("");
});
