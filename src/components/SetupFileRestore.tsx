"use client";

import { useState } from "react";
import { Button } from "./ts/Button";
import { TextInput } from "./ts/Field";
import { useVault } from "./VaultContext";

export function SetupFileRestore({ onBack }: { onBack: () => void }) {
  const { restoreFromFileAtSetup, error, setupInFlight } = useVault();
  const [file, setFile] = useState<File | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLocalError(null);
    if (!file) {
      setLocalError("Choose a backup file.");
      return;
    }
    if (passphrase.length < 8) {
      setLocalError("Use at least 8 characters.");
      return;
    }
    try {
      await restoreFromFileAtSetup(passphrase, file);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not restore this backup.");
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3" data-testid="setup-file-restore">
      <label className="inline-flex min-h-touch cursor-pointer items-center justify-center rounded-control border border-edge px-4 text-sm font-semibold">
        {file ? file.name : "Choose backup file"}
        <input
          type="file"
          accept="application/json"
          className="hidden"
          data-testid="setup-backup-file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>
      <TextInput
        label="Vault passphrase"
        type="password"
        autoComplete="off"
        value={passphrase}
        onChange={(e) => setPassphrase(e.target.value)}
        data-testid="setup-backup-passphrase"
      />
      {(localError || error) && (
        <p role="alert" className="text-sm text-alert">
          {localError || error}
        </p>
      )}
      <Button type="submit" block disabled={setupInFlight} data-testid="setup-file-restore-submit">
        {setupInFlight ? "Opening" : "Open backup file"}
      </Button>
      <Button type="button" variant="quiet" data-testid="setup-file-restore-back" onClick={onBack}>
        Create a new vault instead
      </Button>
    </form>
  );
}
