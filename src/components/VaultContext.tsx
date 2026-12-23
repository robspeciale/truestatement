"use client";

import { createContext, useContext } from "react";
import type { CloudCopyStatus } from "@/lib/setup-view";
import type { IntegrityReport } from "@/lib/types";
import type { Attestation, Child, Draft, SealedEntry, Settings, VaultMeta } from "@/lib/types";

export type VaultStatus = "loading" | "setup" | "locked" | "unlocked";

export interface VaultContextValue {
  status: VaultStatus;
  error: string | null;
  meta: VaultMeta | null;
  entries: SealedEntry[];
  children: Child[];
  draft: Draft | null;
  settings: Settings;
  integrity: IntegrityReport | null;
  cloudCopy: CloudCopyStatus;
  setupInFlight: boolean;
  setup: (passphrase: string, displayName: string) => Promise<void>;
  restoreFromFileAtSetup: (passphrase: string, file: File) => Promise<void>;
  unlock: (passphrase: string) => Promise<void>;
  lock: () => void;
  persistDraft: (draft: Draft | null) => Promise<void>;
  addFiles: (files: File[]) => Promise<void>;
  removeFile: (id: string) => Promise<void>;
  fileUrl: (attachment: { id: string; kind: import("@/lib/types").AttachmentKind; name: string }) => Promise<string | undefined>;
  seal: (attestation?: Attestation) => Promise<SealedEntry>;
  addChild: (name: string, bornOn?: string) => Promise<void>;
  removeChild: (id: string) => Promise<void>;
  saveSettings: (settings: Settings) => Promise<void>;
  runIntegrity: () => Promise<IntegrityReport>;
  exportPdf: (entries: SealedEntry[]) => Promise<Uint8Array>;
  exportRecord: (entries: SealedEntry[]) => Promise<{ pdf: Uint8Array; json: Blob; jsonHash: string }>;
  exportBackup: (passphrase: string) => Promise<Blob>;
  restoreBackup: (passphrase: string, file: File, replace?: boolean) => Promise<void>;
  syncNow: (passphrase: string) => Promise<string>;
  restoreFromCloud: (passphrase: string) => Promise<void>;
  retryCloudCopy: () => void;
  retryTimestamp: (entryHash: string) => Promise<void>;
}

export const VaultContext = createContext<VaultContextValue | null>(null);

export function useVault(): VaultContextValue {
  const value = useContext(VaultContext);
  if (!value) {
    throw new Error("useVault must be used inside Providers");
  }
  return value;
}
