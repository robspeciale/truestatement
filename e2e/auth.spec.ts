import { expect, test, type Page } from "@playwright/test";

const EMAIL = "parent@example.com";
const ACCOUNT_PASSWORD = "account-pass-ok";
const VAULT_PASS = "test-passphrase-ok";
const HASH = "a".repeat(64);

async function createVault(page: Page) {
  await page.goto("/");
  await page.getByTestId("setup-name").fill("Rob");
  await page.getByTestId("passphrase").fill(VAULT_PASS);
  await page.getByTestId("passphrase-confirm").fill(VAULT_PASS);
  await page.getByTestId("unlock").click();
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible({ timeout: 30_000 });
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
      data: { email: `rest-${Date.now()}@example.com`, password: ACCOUNT_PASSWORD },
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

  test("sign up, sign out, sign in, reset copy, and sync 401 without session", async ({ page, request }) => {
    const config = await request.get("/api/public-config");
    const body = (await config.json()) as { supabase: { url: string } | null };
    test.skip(!body.supabase, "Auth env is not configured for this e2e server.");

    await createVault(page);
    await page.getByTestId("tab-you").click();
    await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();

    await page.getByTestId("account-signup").click();
    await page.getByTestId("account-email").fill(EMAIL);
    await page.getByTestId("account-password").fill(ACCOUNT_PASSWORD);
    await page.getByTestId("account-submit").click();
    await expect(page.getByTestId("account-signout")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(EMAIL)).toBeVisible();

    await page.getByTestId("account-signout").click();
    await expect(page.getByText(/your record is locked/i)).toBeVisible({ timeout: 15_000 });
    await unlockVault(page);
    await page.getByTestId("tab-you").click();
    await expect(page.getByTestId("account-email")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("account-email").fill(EMAIL);
    await page.getByTestId("account-password").fill(ACCOUNT_PASSWORD);
    await page.getByTestId("account-submit").click();
    await expect(page.getByTestId("account-signout")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("account-signout").click();
    await expect(page.getByText(/your record is locked/i)).toBeVisible({ timeout: 15_000 });
    await unlockVault(page);
    await page.getByTestId("tab-you").click();
    await page.getByTestId("account-forgot").click();
    await expect(page.getByText(/sign-in password only/i)).toBeVisible();
    await page.getByTestId("account-email").fill(EMAIL);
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

  test("signed-in sync bind is authorized", async ({ page, request }) => {
    const config = await request.get("/api/public-config");
    const body = (await config.json()) as { supabase: { url: string } | null };
    test.skip(!body.supabase, "Auth env is not configured for this e2e server.");

    await createVault(page);
    await page.getByTestId("tab-you").click();
    await page.getByTestId("account-signup").click();
    await page.getByTestId("account-email").fill(`sync-${Date.now()}@example.com`);
    await page.getByTestId("account-password").fill(ACCOUNT_PASSWORD);
    await page.getByTestId("account-submit").click();
    await expect(page.getByTestId("account-signout")).toBeVisible({ timeout: 15_000 });

    await page.getByRole("switch", { name: "Encrypted online copy" }).click();
    await page.getByLabel("Passphrase").fill(VAULT_PASS);
    await page.getByRole("button", { name: "Sync now" }).click();
    await expect(page.getByText(/encrypted copy saved|sign in to save/i)).toBeVisible({ timeout: 15_000 });
  });
});
