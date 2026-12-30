"use client";

import { useState } from "react";
import {
  ACCOUNT_PASSWORD_HINT,
  AUTH_FAILED,
  AUTH_UNAVAILABLE,
  RESET_PASSWORD_HINT,
  RESET_SENT,
} from "@/lib/auth-messages";
import { Button } from "./ts/Button";
import { TextInput } from "./ts/Field";
import { useAuth } from "./AuthContext";

type Mode = "signin" | "reset";

export function AccountForms({ compact = false, embedded = false }: { compact?: boolean; embedded?: boolean }) {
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
      if (mode === "signin") {
        await auth.signIn(email.trim(), password);
      } else {
        await auth.resetPassword(email.trim());
        setMessage(RESET_SENT);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : AUTH_FAILED);
    } finally {
      setBusy(false);
    }
  }

  const heading = mode === "reset" ? "Forgot password" : "Sign in";

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3" data-testid="account-forms">
      {!embedded && <h2 className="text-lg font-semibold text-ink">{heading}</h2>}
      {mode === "reset" ? (
        <p className="text-sm text-ink-2">{RESET_PASSWORD_HINT}</p>
      ) : (
        !compact && <p className="text-sm text-ink-2">{ACCOUNT_PASSWORD_HINT}</p>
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          data-testid="account-password"
          required
        />
      )}
      {(message || auth.error) && (
        <p
          role="alert"
          className={message === RESET_SENT && !auth.error ? "text-sm text-ink-2" : "text-sm text-alert"}
          data-testid="account-message"
        >
          {message || auth.error}
        </p>
      )}
      <Button type="submit" block disabled={busy} data-testid="account-submit">
        {busy ? "Working" : mode === "reset" ? "Send reset link" : "Sign in"}
      </Button>
      <div className="flex flex-col gap-1 text-center text-sm">
        {mode === "reset" ? (
          <button type="button" className="font-semibold text-ink" onClick={() => setMode("signin")}>
            Back to sign in
          </button>
        ) : (
          <button
            type="button"
            className="font-semibold text-ink"
            data-testid="account-forgot"
            onClick={() => {
              setMode("reset");
              setMessage(null);
            }}
          >
            Forgot password
          </button>
        )}
      </div>
    </form>
  );
}
