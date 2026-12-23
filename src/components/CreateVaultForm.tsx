"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "./ts/Button";
import { controlClass } from "./ts/Field";
import { cn } from "./ts/cn";
import { useVault } from "./VaultContext";

export function CreateVaultForm() {
  const { setup, error, setupInFlight } = useVault();
  const [displayName, setDisplayName] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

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

  return (
    <form onSubmit={(e) => void onSetup(e)} className="flex flex-col gap-3" data-testid="create-vault">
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
          placeholder="Vault passphrase"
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
      <Button type="submit" block disabled={busy || setupInFlight} data-testid="unlock" className="min-h-[52px]">
        {busy || setupInFlight ? "Creating" : "Create vault"}
      </Button>
    </form>
  );
}
