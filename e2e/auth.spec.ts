import { expect, test, type Page } from "@playwright/test";

const ACCOUNT_PASSWORD = "account-pass-ok";
const VAULT_PASS = "test-passphrase-ok";
const HASH = "a".repeat(64);

function uniqueEmail(label: string) {
  return `${label}-${Date.now()}@example.com`;
}

async function waitForAccount(page: Page) {
  await expect(page.getByTestId("account-email")).toBeVisible({ timeout: 30_000 });
}

async function signUp(page: Page, email: string) {
  await page.getByRole("radio", { name: "Create account" }).click();
  await page.getByTestId("account-email").fill(email);
  await page.getByTestId("account-password").fill(ACCOUNT_PASSWORD);
  await page.getByTestId("account-submit").click();
}

async function fillCreateVault(page: Page) {
  await expect(page.getByTestId("setup-name")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("setup-name").fill("Rob");
  await page.getByTestId("passphrase").fill(VAULT_PASS);
  await page.getByTestId("passphrase-confirm").fill(VAULT_PASS);
  await page.getByTestId("unlock").click();
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible({ timeout: 30_000 });
}

async function signUpAndCreateVault(page: Page, email: string) {
  await page.goto("/");
  await waitForAccount(page);
  await signUp(page, email);
  await fillCreateVault(page);
}

async function unlockVault(page: Page) {
  await page.getByTestId("passphrase").fill(VAULT_PASS);
  await page.getByTestId("unlock").click();
  await expect(page.getByTestId("tab-you")).toBeVisible({ timeout: 30_000 });
}

test.describe("email/password account", () => {
  test("rejects unauthenticated sync", async ({ request }) => {
    const res = await request.get("/api/sync?vaultId=a1b2c3d4-e5f6-7890-abcd-ef1234567890");
    expect([401, 501]).toContain(res.status());
    expect(await res.text()).toBe("Request failed");
  });

  test("rejects unauthenticated stamp when auth is configured", async ({ request }) => {
    const res = await request.post("/api/stamp", {
      data: { hash: HASH, method: "opentimestamps" },
    });
    expect(res.status()).toBe(401);
    expect(await res.text()).toBe("Request failed");
  });

  test("public config never includes a secret key", async ({ request }) => {
    const res = await request.get("/api/public-config");
    const body = JSON.stringify(await res.json());
    expect(body).not.toMatch(/sb_secret|service_role/i);
  });

  test("direct PostgREST as authenticated is denied", async ({ request }) => {
    const signup = await request.post("http://127.0.0.1:4177/auth/v1/signup", {
      headers: { apikey: "sb_publishable_e2e", "content-type": "application/json" },
      data: { email: uniqueEmail("rest"), password: ACCOUNT_PASSWORD },
    });
    expect(signup.ok()).toBeTruthy();
    const session = (await signup.json()) as { access_token: string; user: { id: string } };
    const rest = await request.post("http://127.0.0.1:4177/rest/v1/vault_owners", {
      headers: {
        apikey: "sb_publishable_e2e",
        authorization: `Bearer ${session.access_token}`,
        "content-type": "application/json",
      },
      data: {
        user_id: session.user.id,
        vault_id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      },
    });
    expect(rest.status()).toBe(403);
  });

  test("fresh device shows email/password first and never flashes create vault", async ({ page }) => {
    await page.route("**/api/public-config", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });
    await page.goto("/");
    await expect(page.getByTestId("auth-loading")).toBeVisible();
    await expect(page.getByTestId("create-vault")).toHaveCount(0);
    await waitForAccount(page);
    await expect(page.getByTestId("account-forms")).toBeVisible();
    await expect(page.getByTestId("create-vault")).toHaveCount(0);
    await expect(page.getByRole("radio", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Create account" })).toBeVisible();
    await expect(page.getByTestId("account-forgot")).toBeVisible();
  });

  test("unavailable auth opens local create vault", async ({ page }) => {
    await page.route("**/api/public-config", async (route) => {
      await route.fulfill({ json: { supabase: null } });
    });
    await page.goto("/");
    await expect(page.getByTestId("setup-name")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("account-email")).toHaveCount(0);
    await expect(page.getByText(/create a passphrase to lock this record/i)).toBeVisible();
  });

  test("signed-in with no backup shows create vault, then auto-syncs", async ({ page, request }) => {
    const config = await request.get("/api/public-config");
    const body = (await config.json()) as { supabase: { url: string } | null };
    test.skip(!body.supabase, "Auth env is not configured for this e2e server.");

    const email = uniqueEmail("nobackup");
    await page.goto("/");
    await waitForAccount(page);
    await signUp(page, email);
    await expect(page.getByTestId("setup-name")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("cloud-passphrase")).toHaveCount(0);
    await expect(page.getByTestId("signed-in-email")).toContainText(email);
    await expect(page.getByText(/separate from your account password/i)).toBeVisible();
    await expect(page.getByTestId("account-signout")).toBeVisible();
    await fillCreateVault(page);
    await page.getByTestId("tab-you").click();
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByRole("switch", { name: "Encrypted online copy" })).toHaveAttribute("aria-checked", "true");
  });

  test("email confirmation message stays on the account screen", async ({ page, request }) => {
    const config = await request.get("/api/public-config");
    const body = (await config.json()) as { supabase: { url: string } | null };
    test.skip(!body.supabase, "Auth env is not configured for this e2e server.");

    await page.goto("/");
    await waitForAccount(page);
    await signUp(page, `wait${Date.now()}+confirm@example.com`);
    await expect(page.getByTestId("account-message")).toContainText(/check your email/i);
    await expect(page.getByTestId("setup-name")).toHaveCount(0);
  });

  test("signed-in with a backup restores on a fresh device", async ({ browser, request }) => {
    const config = await request.get("/api/public-config");
    const body = (await config.json()) as { supabase: { url: string } | null };
    test.skip(!body.supabase, "Auth env is not configured for this e2e server.");

    const email = uniqueEmail("restore");
    const first = await browser.newContext();
    const page1 = await first.newPage();
    await signUpAndCreateVault(page1, email);
    await first.close();

    const second = await browser.newContext();
    const page2 = await second.newPage();
    await page2.goto("/");
    await expect(page2.getByTestId("account-email")).toBeVisible({ timeout: 30_000 });
    await page2.getByTestId("account-email").fill(email);
    await page2.getByTestId("account-password").fill(ACCOUNT_PASSWORD);
    await page2.getByTestId("account-submit").click();
    await expect(page2.getByTestId("cloud-passphrase")).toBeVisible({ timeout: 15_000 });
    await expect(page2.getByTestId("setup-name")).toHaveCount(0);
    await expect(page2.getByTestId("account-signout")).toBeVisible();
    await page2.getByTestId("cloud-passphrase").fill(VAULT_PASS);
    await page2.getByTestId("cloud-restore").click();
    await expect(page2.getByRole("heading", { name: "Log" })).toBeVisible({ timeout: 30_000 });
    await second.close();
  });

  test("sign out, unlock, sign in, and reset copy", async ({ page, request }) => {
    const config = await request.get("/api/public-config");
    const body = (await config.json()) as { supabase: { url: string } | null };
    test.skip(!body.supabase, "Auth env is not configured for this e2e server.");

    const email = uniqueEmail("cycle");
    await signUpAndCreateVault(page, email);
    await page.getByTestId("tab-you").click();
    await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();
    await expect(page.getByTestId("account-signout")).toBeVisible();

    await page.getByTestId("account-signout").click();
    await expect(page.getByText(/your record is locked/i)).toBeVisible({ timeout: 15_000 });
    await unlockVault(page);
    await page.getByTestId("tab-you").click();
    await expect(page.getByTestId("account-email")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("account-email").fill(email);
    await page.getByTestId("account-password").fill(ACCOUNT_PASSWORD);
    await page.getByTestId("account-submit").click();
    await expect(page.getByTestId("account-signout")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("account-signout").click();
    await expect(page.getByText(/your record is locked/i)).toBeVisible({ timeout: 15_000 });
    await unlockVault(page);
    await page.getByTestId("tab-you").click();
    await page.getByTestId("account-forgot").click();
    await expect(page.getByText(/sign-in password only/i)).toBeVisible();
    await page.getByTestId("account-email").fill(email);
    await page.getByTestId("account-submit").click();
    await expect(page.getByTestId("account-message")).toContainText(/vault passphrase/i);

    const sync = await page.evaluate(async () => {
      const res = await fetch("/api/sync?vaultId=a1b2c3d4-e5f6-7890-abcd-ef1234567890", {
        credentials: "include",
      });
      return { status: res.status, text: await res.text() };
    });
    expect(sync.status).toBe(401);
    expect(sync.text).toBe("Request failed");
  });
});
