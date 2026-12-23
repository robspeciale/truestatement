"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { LOCK_SEAL_HASH } from "@/lib/lock-seal";
import { Button } from "./ts/Button";
import { controlClass } from "./ts/Field";
import { PassphraseLock } from "./ts/PassphraseLock";
import { SealEmblem } from "./ts/SealEmblem";
import { cn } from "./ts/cn";
import { AccountForms } from "./AccountForms";
import { CloudRestore } from "./CloudRestore";
import { useAuth } from "./AuthContext";
import { useVault } from "./VaultContext";

export function LockScreen() {
  const { status, setup, unlock, error } = useVault();
  const auth = useAuth();
  const isSetup = status === "setup";
  const [accountOpen, setAccountOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function onUnlock(value: string) {
    setLocalError(null);
    if (value.length < 8) {
      setLocalError("Use at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      await unlock(value);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not unlock");
    } finally {
      setBusy(false);
    }
  }

  async function onSetup(event: React.FormEvent) {
    event.preventDefault();
    setLocalError(null);
    if (passphrase.length < 8) {
      setLocalError("Use at least 8 characters.");
      return;
    }
    if (passphrase !== confirm) {
      setLocalError("Passphrases do not match.");
      return;
    }
    setBusy(true);
    try {
      await setup(passphrase, displayName);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not continue");
    } finally {
      setBusy(false);
    }
  }

  if (!isSetup) {
    return (
      <PassphraseLock
        headHash={LOCK_SEAL_HASH}
        error={localError || error || undefined}
        busy={busy}
        onUnlock={(value) => void onUnlock(value)}
        className="mx-auto max-w-md"
      />
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-7">
      <div
        className={cn(
          "flex flex-col items-center text-center",
          accountOpen ? "shrink-0 pt-6" : "flex-1 justify-center pt-10",
        )}
      >
        <SealEmblem
          hash={LOCK_SEAL_HASH}
          label="TrueStatement"
          size={accountOpen ? 72 : 164}
          className="drop-shadow-[0_12px_18px_rgba(110,26,39,0.28)]"
        />
        <h1 className={cn("record-text font-semibold text-ink", accountOpen ? "mt-4 text-2xl" : "mt-9 text-display")}>
          TrueStatement
        </h1>
        <p className="mt-2 max-w-[30ch] text-base text-ink-2">
          {accountOpen
            ? "Sign in with the account password, then open the copy with your vault passphrase."
            : "Create a passphrase to lock this record. If you forget it, the records cannot be recovered."}
        </p>
      </div>
      <div className="flex flex-col gap-3 pb-10">
        {!accountOpen && (
          <form onSubmit={(e) => void onSetup(e)} className="flex flex-col gap-3">
            <label className="sr-only" htmlFor="setup-name">
              Your name
            </label>
            <input
              id="setup-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="name"
              placeholder="Your name"
              data-testid="setup-name"
              className={cn(controlClass, "min-h-[52px]")}
            />
            <div className="relative">
              <input
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Passphrase"
                data-testid="passphrase"
                className={cn(controlClass, "min-h-[52px] pr-12")}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? "Hide passphrase" : "Show passphrase"}
                className="absolute right-1 top-1/2 grid h-touch w-touch -translate-y-1/2 place-items-center rounded-control text-ink-2 hover:text-ink"
              >
                {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              </button>
            </div>
            <input
              type={show ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm passphrase"
              data-testid="passphrase-confirm"
              className={cn(controlClass, "min-h-[52px]")}
            />
            {(localError || error) && (
              <p role="alert" className="text-sm text-alert">
                {localError || error}
              </p>
            )}
            <Button type="submit" block disabled={busy} data-testid="unlock" className="min-h-[52px]">
              {busy ? "Creating" : "Create vault"}
            </Button>
          </form>
        )}
        {auth.status === "signed-in" && accountOpen && <CloudRestore />}
        {auth.status === "signed-in" && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className="w-full text-center text-sm font-semibold text-ink"
              data-testid="open-account"
              onClick={() => setAccountOpen((open) => !open)}
            >
              {accountOpen ? "Create a vault on this phone" : "Open the encrypted copy instead"}
            </button>
            <Button type="button" variant="secondary" data-testid="account-signout" onClick={() => void auth.signOut()}>
              Sign out
            </Button>
          </div>
        )}
        {auth.status !== "unavailable" && auth.status !== "loading" && auth.status !== "signed-in" && (
          <div>
            <button
              type="button"
              className="w-full text-center text-sm font-semibold text-ink"
              data-testid="open-account"
              onClick={() => setAccountOpen((open) => !open)}
            >
              {accountOpen ? "Create a vault on this phone" : "I already have an account"}
            </button>
            {accountOpen && (
              <div className="mt-4">
                <AccountForms compact />
              </div>
            )}
          </div>
        )}
        {!accountOpen && (
          <p className="mt-2 text-center text-sm text-ink-2">
            TrueStatement keeps a private record. It is not legal advice and does not replace a lawyer.
          </p>
        )}
      </div>
    </main>
  );
}
