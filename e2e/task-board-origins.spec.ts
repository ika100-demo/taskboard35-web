import { expect, test } from "@playwright/test";

// No Task API runs here: the page shows its load message and the submit its create-failed message,
// and the browser must still talk only to the web UI's own origin.
test.skip(!!process.env.SMOKE_BASE_URL, "local-only: needs the app started by playwright.config");

test("AC-001.3 the browser sends requests only to the web UI's own origin", async ({ page, baseURL }) => {
  const origin = new URL(baseURL as string).origin;
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Task board" })).toBeVisible();

  await page.getByLabel("Title").fill("Buy milk");
  await page.getByLabel(/Due date/).fill("2026-12-24");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /could not be created|Buy milk|limit|unavailable/ })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Buy milk");

  const external = urls.filter((url) => {
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("about:")) return false;
    return new URL(url).origin !== origin;
  });
  expect(external).toEqual([]);
  expect(urls.some((url) => /localhost:8080|taskboard35-api/.test(url))).toBe(false);
  expect(urls.length).toBeGreaterThan(1);
});
