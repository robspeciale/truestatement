"use client";

import { useState } from "react";
import {
  ACCOUNT_PASSWORD_HINT,
  AUTH_UNAVAILABLE,
  CONFIRM_EMAIL,
  RESET_PASSWORD_HINT,
  RESET_SENT,
} from "@/lib/auth-messages";
import { Button } from "./ts/Button";
import { TextInput } from "./ts/Field";
import { useAuth } from "./AuthContext";

type Mode = "signin" | "signup" | "reset";

export function AccountForms({ compact = false }: { compact?: boolean }) {
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (auth.status === "unavailable") {
    return <p className="text-sm text-ink-2">{AUTH_UNAVAILABLE}</p>;
  }
  if (auth.status === "loading") {
    return <p className="text-sm text-ink-2">Checking account…</p>;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        const result = await auth.signUp(email.trim(), password);
        setMessage(result === "confirm" ? CONFIRM_EMAIL : "Signed in.");
      } else if (mode === "signin") {
        await auth.signIn(email.trim(), password);
      } else {
        await auth.resetPassword(email.trim());
        setMessage(RESET_SENT);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not continue");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3">
      {!compact && (
        <p className="text-sm text-ink-2">
          {mode === "reset" ? RESET_PASSWORD_HINT : ACCOUNT_PASSWORD_HINT}
        </p>
      )}
      <TextInput
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        data-testid="account-email"
        required
      />
      {mode !== "reset" && (
        <TextInput
          label="Account password"
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          data-testid="account-password"
          required
        />
      )}
      {(message || auth.error) && (
        <p
          role="alert"
          className={auth.error ? "text-sm text-alert" : "text-sm text-ink-2"}
          data-testid="account-message"
        >
          {message || auth.error}
        </p>
      )}
      <Button type="submit" block disabled={busy} data-testid="account-submit">
        {busy ? "Working" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
      </Button>
      <div className="flex flex-col gap-1 text-center text-sm">
        {mode !== "signin" && (
          <button type="button" className="font-semibold text-ink" onClick={() => setMode("signin")}>
            Sign in
          </button>
        )}
        {mode !== "signup" && (
          <button
            type="button"
            className="font-semibold text-ink"
            data-testid="account-signup"
            onClick={() => setMode("signup")}
          >
            Create an account
          </button>
        )}
        {mode !== "reset" && (
          <button
            type="button"
            className="font-semibold text-ink"
            data-testid="account-forgot"
            onClick={() => setMode("reset")}
          >
            Forgot account password?
          </button>
        )}
      </div>
    </form>
  );
}
