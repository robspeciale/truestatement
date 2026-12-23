"use client";

import { useState } from "react";
import { Disclaimer } from "@/components/Disclaimer";
import { applyAppearance, writeAppearance } from "@/components/ThemeProvider";
import { AccountPanel } from "@/components/AccountPanel";
import { useVault } from "@/components/VaultContext";
import { Button } from "@/components/ts/Button";
import { IntegrityStatus, type IntegrityState } from "@/components/ts/IntegrityStatus";
import { Segmented, Switch, TextInput } from "@/components/ts/Field";
import { SyncStatus } from "@/components/ts/SyncStatus";
import { ScreenTitle } from "@/components/ts/TopBar";
import type { Appearance, TimestampMethod } from "@/lib/types";

export default function YouPage() {
  const { children, addChild, removeChild, settings, saveSettings, lock, syncNow, meta, runIntegrity, integrity, entries } =
    useVault();
  const [name, setName] = useState("");
  const [syncPass, setSyncPass] = useState("");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const appearance: Appearance = settings.appearance ?? "system";

  async function onCheck() {
    setChecking(true);
    try {
      await runIntegrity();
    } finally {
      setChecking(false);
    }
  }

  const integrityState: IntegrityState | null = checking
    ? { kind: "running", done: 0, total: Math.max(entries.length, 1) }
    : integrity
      ? integrity.ok
        ? {
            kind: "ok",
            entries: integrity.entryCount,
            files: entries.reduce((n, e) => n + e.attachments.length, 0),
            checkedAt: new Date(),
          }
        : { kind: "problem", failing: integrity.breaks.length, checkedAt: new Date() }
      : null;

  return (
    <div className="mx-auto max-w-lg">
      <ScreenTitle>You</ScreenTitle>
      <div className="flex flex-col gap-6 px-gutter pb-10">
        {integrityState ? (
          <IntegrityStatus state={integrityState} onRun={() => void onCheck()} />
        ) : (
          <section className="rounded-sheet bg-sheet p-5 shadow-sheet">
            <h2 className="text-lg font-semibold text-ink">Integrity</h2>
            <p className="mt-1 text-base text-ink-2">Recompute every seal and walk the chain.</p>
            <Button className="mt-4 w-full" variant="secondary" data-testid="integrity-check" onClick={() => void onCheck()}>
              Check integrity
            </Button>
          </section>
        )}

        <section className="rounded-sheet bg-sheet p-5 shadow-sheet">
          <h2 className="text-lg font-semibold text-ink">Children</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {children.map((child) => (
              <li key={child.id} className="flex min-h-touch items-center justify-between gap-2 text-base">
                <span>{child.name}</span>
                <button type="button" className="text-sm font-semibold text-alert" onClick={() => void removeChild(child.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
              data-testid="child-name"
              className="min-h-touch min-w-0 flex-1 rounded-control border border-edge bg-sheet px-3.5"
            />
            <Button
              type="button"
              variant="secondary"
              data-testid="add-child"
              onClick={() => {
                if (!name.trim()) return;
                void addChild(name.trim());
                setName("");
              }}
            >
              Add
            </Button>
          </div>
        </section>

        <section className="rounded-sheet bg-sheet p-5 shadow-sheet">
          <h2 className="mb-3 text-lg font-semibold text-ink">Appearance</h2>
          <Segmented
            label="Appearance"
            value={appearance}
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            onChange={(value) => {
              writeAppearance(value);
              applyAppearance(value);
              void saveSettings({ ...settings, appearance: value });
            }}
          />
        </section>

        <AccountPanel />

        <section className="rounded-sheet bg-sheet p-5 shadow-sheet">
          <h2 className="text-lg font-semibold text-ink">Sync</h2>
          <Switch
            checked={settings.syncEnabled}
            onChange={(v) => void saveSettings({ ...settings, syncEnabled: v })}
            label="Encrypted online copy"
            description="Optional. Ciphertext and hashes only."
          />
          <p className="mt-4 text-sm font-semibold text-ink">Timestamp method</p>
          <div className="mt-2">
            <Segmented
              label="Timestamp method"
              value={settings.timestampPref}
              options={[
                { value: "opentimestamps", label: "OpenTimestamps" },
                { value: "rfc3161", label: "RFC 3161" },
              ]}
              onChange={(value) =>
                void saveSettings({ ...settings, timestampPref: value as TimestampMethod })
              }
            />
          </div>
          {settings.syncEnabled && (
            <div className="mt-4 flex flex-col gap-2">
              <SyncStatus
                state={
                  settings.lastSyncAt
                    ? { kind: "synced", at: new Date(settings.lastSyncAt) }
                    : { kind: "offline", pending: 0 }
                }
              />
              <TextInput
                label="Passphrase"
                type="password"
                value={syncPass}
                onChange={(e) => setSyncPass(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  void syncNow(syncPass)
                    .then(setSyncMessage)
                    .catch((err) => setSyncMessage(err instanceof Error ? err.message : "Sync failed"))
                }
              >
                Sync now
              </Button>
            </div>
          )}
          {syncMessage && <p className="mt-2 text-sm">{syncMessage}</p>}
          <p className="mt-2 text-sm text-ink-2">
            Sign in above to copy this record to another phone. You still type the vault passphrase to
            open it. Vault {meta?.vaultId ?? "—"}.
          </p>
        </section>

        <section className="rounded-sheet bg-sheet p-5 shadow-sheet">
          <h2 className="text-lg font-semibold text-ink">This device</h2>
          <p className="mt-1 text-base">{settings.displayName || "Unnamed"}</p>
          <Button type="button" variant="secondary" className="mt-3" data-testid="lock" onClick={lock}>
            Lock
          </Button>
        </section>
        <Disclaimer />
      </div>
    </div>
  );
}
