"use client";

import { useState } from "react";
import { CLOUD_RESTORE_FAILED } from "@/lib/auth-messages";
import { Button } from "./ts/Button";
import { TextInput } from "./ts/Field";
import { useAuth } from "./AuthContext";
import { useVault } from "./VaultContext";

export function CloudRestore() {
  const auth = useAuth();
  const { restoreFromCloud } = useVault();
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (auth.status !== "signed-in") {
    return null;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (passphrase.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      await restoreFromCloud(passphrase);
    } catch {
      setError(CLOUD_RESTORE_FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3" data-testid="cloud-restore-form">
      <TextInput
        label="Vault passphrase"
        type="password"
        autoComplete="off"
        value={passphrase}
        onChange={(e) => setPassphrase(e.target.value)}
        data-testid="cloud-passphrase"
      />
      {error && (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      )}
      <Button type="submit" block disabled={busy} data-testid="cloud-restore">
        {busy ? "Opening" : "Open encrypted copy"}
      </Button>
    </form>
  );
}
