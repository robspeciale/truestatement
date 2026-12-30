import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import path from "node:path";

test.setTimeout(180_000);

const PASS = "test-passphrase-ok";
const fixture = path.join(__dirname, "fixtures", "note.png");

async function createVault(page: Page, request: APIRequestContext) {
  const email = `app-${Date.now()}@example.com`;
  const seeded = await request.post("http://127.0.0.1:4177/e2e/seed", {
    data: { email, password: "account-pass-ok" },
  });
  expect(seeded.ok()).toBeTruthy();
  await page.goto("/");
  await expect(page.getByTestId("account-email")).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: "docs/screenshots/lock.png", fullPage: true });
  await page.getByTestId("account-email").fill(email);
  await page.getByTestId("account-password").fill("account-pass-ok");
  await page.getByTestId("account-submit").click();
  await expect(page.getByTestId("setup-name")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("setup-name").fill("Rob");
  await page.getByTestId("passphrase").fill(PASS);
  await page.getByTestId("passphrase-confirm").fill(PASS);
  await page.getByTestId("unlock").click();
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible({ timeout: 30_000 });
}

test.describe("TrueStatement v1", () => {
  test("create, attach, seal, integrity, pdf, and backdated attestation", async ({ page, request }) => {
    await createVault(page, request);
    await page.screenshot({ path: "docs/screenshots/timeline-empty.png", fullPage: true });

    await page.getByTestId("new-entry").click();
    await page.getByTestId("entry-body").fill("Pickup from school, handed over backpack.");
    await page.getByRole("radio", { name: "Pickup and dropoff" }).click({ force: true });
    await page.getByTestId("entry-files").setInputFiles(fixture);
    await expect(page.getByTestId("attachment")).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: "docs/screenshots/new-entry.png", fullPage: true });
    await page.getByTestId("review-and-seal").click();
    await page.getByTestId("seal-entry").click();
    await expect(page.getByText("Sealed", { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Back to log" }).click();
    await expect(page.getByRole("heading", { name: "Log" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Pickup from school")).toBeVisible();
    await page.screenshot({ path: "docs/screenshots/timeline.png", fullPage: true });

    await page.getByTestId("tab-you").click();
    await expect(page.getByRole("heading", { name: "You" })).toBeVisible();
    await page.getByTestId("child-name").fill("Sam");
    await page.getByTestId("add-child").click();
    await expect(page.getByText("Sam")).toBeVisible();
    await page.getByTestId("integrity-check").click();
    await expect(page.getByTestId("integrity-result")).toContainText(/intact/i, { timeout: 30_000 });
    await page.screenshot({ path: "docs/screenshots/you.png" });
    await page.getByRole("radio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
    await page.screenshot({ path: "docs/screenshots/you-dark.png" });
    await page.getByTestId("lock").click();
    await expect(page.getByRole("heading", { name: "TrueStatement" })).toBeVisible();
    await page.screenshot({ path: "docs/screenshots/lock-dark.png" });
    await page.getByTestId("passphrase").fill(PASS);
    await page.getByTestId("unlock").click();
    await expect(page.getByRole("heading", { name: "You" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("radio", { name: "Light" }).click();

    await page.getByTestId("tab-record").click();
    await expect(page.getByRole("heading", { name: "Record" })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-pdf").click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.(pdf|json)$/);
    await page.screenshot({ path: "docs/screenshots/record.png" });

    await page.getByTestId("tab-log").click();
    await page.getByTestId("new-entry").click();
    await page.getByTestId("entry-body").fill("Earlier conversation at the gate.");
    await page.getByTestId("entry-when-date").fill("2024-01-15");
    await page.getByTestId("entry-when-time").fill("09:30");
    await page.getByTestId("review-and-seal").click();
    await expect(page.getByTestId("attestation")).toBeVisible();
    await page.getByTestId("seal-entry").click();
    await expect(page.getByText("Confirm the attestation before sealing.")).toBeVisible();
    await page.getByTestId("attestation-check").check({ force: true });
    await page.getByTestId("attestation-name").fill("Rob Speciale");
    await page.getByTestId("seal-entry").click();
    await expect(page.getByText("Sealed", { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Back to log" }).click();
    await expect(page.getByRole("heading", { name: "Log" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Recorded later")).toBeVisible();
    await page.screenshot({ path: "docs/screenshots/recorded-later.png", fullPage: true });
  });
});
