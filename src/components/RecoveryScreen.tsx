"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RECOVERY_BODY, RECOVERY_TITLE } from "@/lib/auth-messages";
import { Button } from "./ts/Button";
import { TextInput } from "./ts/Field";
import { useAuth } from "./AuthContext";

export function RecoveryScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await auth.updatePassword(password);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-7">
      <h1 className="record-text text-display font-semibold text-ink">{RECOVERY_TITLE}</h1>
      <p className="mt-3 text-base text-ink-2">{RECOVERY_BODY}</p>
      <form onSubmit={(e) => void onSubmit(e)} className="mt-6 flex flex-col gap-3">
        <TextInput
          label="New account password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          data-testid="recovery-password"
        />
        <TextInput
          label="Confirm account password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          data-testid="recovery-password-confirm"
        />
        {error && (
          <p role="alert" className="text-sm text-alert">
            {error}
          </p>
        )}
        <Button type="submit" block disabled={busy} data-testid="recovery-submit">
          {busy ? "Saving" : "Save password"}
        </Button>
      </form>
    </main>
  );
}
