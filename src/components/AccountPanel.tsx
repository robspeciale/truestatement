"use client";

import { ACCOUNT_PASSWORD_HINT } from "@/lib/auth-messages";
import { Button } from "./ts/Button";
import { AccountForms } from "./AccountForms";
import { useAuth } from "./AuthContext";

export function AccountPanel() {
  const auth = useAuth();

  return (
    <section className="rounded-sheet bg-sheet p-5 shadow-sheet">
      <h2 className="text-lg font-semibold text-ink">Account</h2>
      {auth.status === "signed-in" || auth.status === "recovery" ? (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-base text-ink">{auth.user?.email}</p>
          <p className="text-sm text-ink-2">{ACCOUNT_PASSWORD_HINT}</p>
          <Button type="button" variant="secondary" data-testid="account-signout" onClick={() => void auth.signOut()}>
            Sign out
          </Button>
        </div>
      ) : (
        <div className="mt-3">
          <AccountForms embedded />
        </div>
      )}
    </section>
  );
}
