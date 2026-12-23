"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { appendSealed, lastHash, sealEntry, verifyChain } from "@/lib/chain";
import { loadFile, loadMeta, saveChildren, saveDraft, saveEntries, saveFile, saveSettings } from "@/lib/db";
import { assertFileCount, metaFromFile } from "@/lib/files";
import { buildVerificationExport } from "@/lib/export-json";
import { buildRecordPdf } from "@/lib/pdf";
import { safePreviewType } from "@/lib/safe-mime";
import { SIGN_IN_TO_SYNC, NO_CLOUD_COPY, FIRST_COPY_FAILED } from "@/lib/auth-messages";
import { notifyVaultPresent, subscribeVaultPresent } from "@/lib/vault-channel";
import { RestoreError } from "@/lib/restore";
import { uploadFirstCloudCopy } from "@/lib/setup-bind";
import { createSetupGate } from "@/lib/setup-gate";
import type { CloudCopyStatus } from "@/lib/setup-view";
import { rotateSyncToken, downloadSnapshot, hasCloudSnapshot, uploadSnapshot } from "@/lib/sync";
import { stampHash } from "@/lib/timestamps";
import type {
  Attestation,
  BackupFile,
  Child,
  Draft,
  IntegrityReport,
  SealedEntry,
  Settings,
  VaultMeta,
} from "@/lib/types";
import { emptyDraft } from "@/lib/draft";
import { createMutationQueue } from "@/lib/queue";
import {
  createVault,
  exportEncryptedBackup,
  openVaultFromBackup,
  restoreFromBackup,
  unlockVault,
  type OpenVault,
} from "@/lib/vault";
import { useAuth } from "./AuthContext";
import { VaultContext, type VaultContextValue, type VaultStatus } from "./VaultContext";

const emptySettings: Settings = {
  displayName: "",
  syncEnabled: false,
  timestampPref: "opentimestamps",
  appearance: "system",
};

const IDLE_LOCK_MS = 5 * 60 * 1000;

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const open = useRef<OpenVault | null>(null);
  const urls = useRef<Record<string, string>>({});
  const enqueue = useRef(createMutationQueue()).current;
  const [status, setStatus] = useState<VaultStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<VaultMeta | null>(null);
  const [entries, setEntries] = useState<SealedEntry[]>([]);
  const [kids, setKids] = useState<Child[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [settings, setSettings] = useState<Settings>(emptySettings);
  const [integrity, setIntegrity] = useState<IntegrityReport | null>(null);
  const [cloudProbe, setCloudProbe] = useState<{
    userId: string;
    status: Exclude<CloudCopyStatus, "idle">;
  } | null>(null);
  const [cloudCopyTick, setCloudCopyTick] = useState(0);
  const [setupInFlight, setSetupInFlight] = useState(false);
  const setupInFlightRef = useRef(false);
  const setupGateRef = useRef(createSetupGate());
  const authRef = useRef(auth);
  const accessTokenRef = useRef(auth.accessToken);

  useEffect(() => {
    authRef.current = auth;
    accessTokenRef.current = auth.accessToken;
  });

  const publish = useCallback((vault: OpenVault) => {
    open.current = vault;
    setMeta(vault.meta);
    setEntries(vault.entries);
    setKids(vault.children);
    setDraft(vault.draft);
    setSettings(vault.settings);
  }, []);

  useEffect(() => {
    loadMeta().then((found) => setStatus(found ? "locked" : "setup"));
  }, []);

  useEffect(() => {
    return subscribeVaultPresent(() => {
      if (open.current || setupInFlightRef.current) {
        return;
      }
      setupGateRef.current.cancel();
      void loadMeta().then((found) => {
        if (found) {
          setStatus("locked");
        }
      });
    });
  }, []);

  useEffect(() => {
    const userId = auth.user?.id;
    if (status !== "setup" || auth.status !== "signed-in" || !userId) {
      return;
    }
    const token = accessTokenRef.current;
    if (!token) {
      return;
    }
    let cancelled = false;
    void hasCloudSnapshot({ accessToken: token })
      .then((present) => {
        if (!cancelled) {
          setCloudProbe({ userId, status: present ? "present" : "absent" });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCloudProbe({ userId, status: "error" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [status, auth.status, auth.user?.id, cloudCopyTick]);

  const retryCloudCopy = useCallback(() => {
    setCloudProbe(null);
    setCloudCopyTick((n) => n + 1);
  }, []);

  const cloudCopy: CloudCopyStatus =
    status === "setup" && auth.status === "signed-in" && auth.user?.id
      ? cloudProbe && cloudProbe.userId === auth.user.id
        ? cloudProbe.status
        : "checking"
      : "idle";

  const lock = useCallback(() => {
    open.current = null;
    Object.values(urls.current).forEach((url) => URL.revokeObjectURL(url));
    urls.current = {};
    setEntries([]);
    setKids([]);
    setDraft(null);
    setIntegrity(null);
    setStatus("locked");
  }, []);

  const beginSetupWork = useCallback(() => {
    setupInFlightRef.current = true;
    setSetupInFlight(true);
  }, []);

  const endSetupWork = useCallback(() => {
    setupInFlightRef.current = false;
    setSetupInFlight(false);
  }, []);

  const stillSignedIn = useCallback(() => {
    return authRef.current.status === "signed-in" && !!authRef.current.user?.id;
  }, []);

  const openIfStillLive = useCallback(
    async (vault: OpenVault, passphrase: string, token: number) => {
      if (!setupGateRef.current.isLive(token)) {
        if (open.current) lock();
        else setStatus("locked");
        return;
      }
      const accessToken = accessTokenRef.current;
      let copyError: string | null = null;
      if (accessToken && stillSignedIn()) {
        try {
          const result = await uploadFirstCloudCopy(vault, passphrase, accessToken);
          if (!result.ok) {
            copyError = result.message || FIRST_COPY_FAILED;
          }
        } catch {
          copyError = FIRST_COPY_FAILED;
        }
      }
      if (!setupGateRef.current.isLive(token)) {
        lock();
        return;
      }
      publish(vault);
      if (!setupGateRef.current.isLive(token)) {
        lock();
        return;
      }
      setStatus("unlocked");
      notifyVaultPresent();
      if (copyError) {
        setError(copyError);
      }
    },
    [lock, publish, stillSignedIn],
  );

  const setup = useCallback(async (passphrase: string, displayName: string) => {
    const token = setupGateRef.current.token();
    setError(null);
    beginSetupWork();
    try {
      const vault = await createVault(passphrase, displayName);
      await openIfStillLive(vault, passphrase, token);
    } finally {
      endSetupWork();
    }
  }, [beginSetupWork, endSetupWork, openIfStillLive]);

  const restoreFromFileAtSetup = useCallback(async (passphrase: string, file: File) => {
    const token = setupGateRef.current.token();
    setError(null);
    beginSetupWork();
    try {
      let parsed: BackupFile;
      try {
        parsed = JSON.parse(await file.text()) as BackupFile;
      } catch {
        throw new RestoreError("Backup is not a vault snapshot.", "INVALID");
      }
      const vault = await openVaultFromBackup(passphrase, parsed, { freshIdentity: true });
      await openIfStillLive(vault, passphrase, token);
    } finally {
      endSetupWork();
    }
  }, [beginSetupWork, endSetupWork, openIfStillLive]);

  const unlock = useCallback(async (passphrase: string) => {
    setError(null);
    try {
      const vault = await unlockVault(passphrase);
      if (vault.replacedSyncToken && vault.replacedSyncToken !== vault.syncToken && auth.accessToken) {
        await rotateSyncToken(vault.meta.vaultId, vault.replacedSyncToken, vault.syncToken, {
          accessToken: auth.accessToken,
        });
      }
      publish(vault);
      setStatus("unlocked");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unlock");
      throw err;
    }
  }, [auth.accessToken, publish]);

  const previousAuth = useRef(auth.status);
  useEffect(() => {
    const previous = previousAuth.current;
    previousAuth.current = auth.status;
    const leftAccount = previous === "signed-in" || previous === "recovery";
    if (leftAccount && auth.status === "signed-out") {
      setupGateRef.current.cancel();
      if (status === "unlocked" || setupInFlightRef.current || open.current) {
        lock();
      }
    }
  }, [auth.status, lock, status]);

  useEffect(() => {
    if (status !== "unlocked") return;
    let timer = window.setTimeout(() => lock(), IDLE_LOCK_MS);
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => lock(), IDLE_LOCK_MS);
    };
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown"];
    events.forEach((name) => window.addEventListener(name, bump));
    return () => {
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, bump));
    };
  }, [status, lock]);

  const persistDraft = useCallback(async (next: Draft | null) => {
    const vault = open.current;
    if (!vault) return;
    await saveDraft(vault.key, vault.meta.vaultId, next);
    vault.draft = next;
    setDraft(next);
  }, []);

  const addFiles = useCallback(async (files: File[]) => {
    const vault = open.current;
    if (!vault) return;
    const current = vault.draft ?? emptyDraft();
    assertFileCount(current.attachments.length, files.length);
    const added = [];
    for (const file of files) {
      const id = crypto.randomUUID();
      const meta = await metaFromFile(file, {
        id,
        name: file.name,
        mimeType: file.type,
        lastModified: file.lastModified,
      });
      await saveFile(vault.key, vault.meta.vaultId, id, file);
      added.push(meta);
    }
    await persistDraft({
      ...current,
      attachments: [...current.attachments, ...added],
      updatedAt: new Date().toISOString(),
    });
  }, [persistDraft]);

  const removeFile = useCallback(async (id: string) => {
    const vault = open.current;
    if (!vault?.draft) return;
    await persistDraft({
      ...vault.draft,
      attachments: vault.draft.attachments.filter((a) => a.id !== id),
      updatedAt: new Date().toISOString(),
    });
  }, [persistDraft]);

  const fileUrl = useCallback(async (attachment: { id: string; kind: import("@/lib/types").AttachmentKind; name: string }) => {
    const vault = open.current;
    if (!vault) return undefined;
    if (urls.current[attachment.id]) return urls.current[attachment.id];
    const bytes = await loadFile(vault.key, vault.meta.vaultId, attachment.id);
    if (!bytes) return undefined;
    const type = safePreviewType(attachment.kind, attachment.name);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    urls.current[attachment.id] = url;
    return url;
  }, []);

  const seal = useCallback(async (attestation?: Attestation) => {
    return enqueue(async () => {
      const vault = open.current;
      if (!vault?.draft) {
        throw new Error("Nothing to seal");
      }
      const original = vault.draft.correctsId
        ? vault.entries.find((e) => e.payload.id === vault.draft?.correctsId)
        : undefined;
      const occurredAt = new Date(vault.draft.occurredAt);
      const sealedAt = attestation ? new Date(attestation.sealedAt) : new Date();
      const sealed = await sealEntry({
        payload: {
          id: vault.draft.id,
          body: vault.draft.body,
          category: vault.draft.category,
          childIds: vault.draft.childIds,
          people: vault.draft.people.filter((p) => p.name.trim()),
          occurredAt: occurredAt.toISOString(),
          place: vault.draft.place.trim() || undefined,
          incident: vault.draft.incident,
          isImport: vault.draft.isImport,
          importSource: vault.draft.importSource.trim() || undefined,
          attachmentIds: vault.draft.attachments.map((a) => a.id),
          correctsId: vault.draft.correctsId,
        },
        attachments: vault.draft.attachments,
        prevHash: lastHash(vault.entries),
        sealedAt,
        attestation,
        originalOccurredAt: original ? new Date(original.payload.occurredAt) : undefined,
      });
      const next = appendSealed(vault.entries, sealed);
      await saveEntries(vault.key, vault.meta.vaultId, next);
      await saveDraft(vault.key, vault.meta.vaultId, null);
      vault.entries = next;
      vault.draft = null;
      setEntries(next);
      setDraft(null);
      stampHash(sealed.hash, vault.settings.timestampPref, {
        accessToken: auth.accessToken,
      })
        .then((timestamp) =>
          enqueue(async () => {
            const current = open.current;
            if (!current) return;
            const updated = current.entries.map((entry) =>
              entry.hash === sealed.hash ? { ...entry, timestamp } : entry,
            );
            await saveEntries(current.key, current.meta.vaultId, updated);
            current.entries = updated;
            setEntries(updated);
          }),
        )
        .catch(() => undefined);
      return sealed;
    });
  }, [auth.accessToken, enqueue]);

  const addChild = useCallback(async (name: string, bornOn?: string) => {
    const vault = open.current;
    if (!vault) return;
    const next = [...vault.children, { id: crypto.randomUUID(), name: name.trim(), bornOn }];
    await saveChildren(vault.key, vault.meta.vaultId, next);
    vault.children = next;
    setKids(next);
  }, []);

  const removeChild = useCallback(async (id: string) => {
    const vault = open.current;
    if (!vault) return;
    const next = vault.children.filter((c) => c.id !== id);
    await saveChildren(vault.key, vault.meta.vaultId, next);
    vault.children = next;
    setKids(next);
  }, []);

  const saveSettingsCb = useCallback(async (next: Settings) => {
    const vault = open.current;
    if (!vault) return;
    await saveSettings(vault.key, vault.meta.vaultId, next);
    vault.settings = next;
    setSettings(next);
  }, []);

  const runIntegrity = useCallback(async () => {
    const vault = open.current;
    if (!vault) throw new Error("Locked");
    const fileBytes: Record<string, Uint8Array> = {};
    for (const entry of vault.entries) {
      for (const attachment of entry.attachments) {
        const bytes = await loadFile(vault.key, vault.meta.vaultId, attachment.id);
        if (bytes) fileBytes[attachment.id] = bytes;
      }
    }
    const report = await verifyChain(vault.entries, fileBytes);
    setIntegrity(report);
    return report;
  }, []);

  const exportPdf = useCallback(async (selected: SealedEntry[]) => {
    const vault = open.current;
    if (!vault) throw new Error("Locked");
    const fileBytes: Record<string, Uint8Array> = {};
    for (const entry of selected) {
      for (const attachment of entry.attachments) {
        const bytes = await loadFile(vault.key, vault.meta.vaultId, attachment.id);
        if (bytes) fileBytes[attachment.id] = bytes;
      }
    }
    const generatedAt = new Date().toISOString();
    const report = await verifyChain(selected, fileBytes);
    const verification = await buildVerificationExport({
      entries: selected,
      children: vault.children,
      owner: vault.settings.displayName || "Unnamed",
      generatedAt,
      report,
    });
    return buildRecordPdf({
      entries: selected,
      children: vault.children,
      owner: vault.settings.displayName || "Unnamed",
      generatedAt,
      fileBytes,
      report,
      exportHash: verification.hash,
    });
  }, []);

  const exportRecord = useCallback(async (selected: SealedEntry[]) => {
    const vault = open.current;
    if (!vault) throw new Error("Locked");
    const fileBytes: Record<string, Uint8Array> = {};
    for (const entry of selected) {
      for (const attachment of entry.attachments) {
        const bytes = await loadFile(vault.key, vault.meta.vaultId, attachment.id);
        if (bytes) fileBytes[attachment.id] = bytes;
      }
    }
    const generatedAt = new Date().toISOString();
    const report = await verifyChain(selected, fileBytes);
    const verification = await buildVerificationExport({
      entries: selected,
      children: vault.children,
      owner: vault.settings.displayName || "Unnamed",
      generatedAt,
      report,
    });
    const pdf = await buildRecordPdf({
      entries: selected,
      children: vault.children,
      owner: vault.settings.displayName || "Unnamed",
      generatedAt,
      fileBytes,
      report,
      exportHash: verification.hash,
    });
    return {
      pdf,
      json: new Blob([verification.json], { type: "application/json" }),
      jsonHash: verification.hash,
    };
  }, []);

  const retryTimestamp = useCallback(async (entryHash: string) => {
    return enqueue(async () => {
      const vault = open.current;
      if (!vault) return;
      const timestamp = await stampHash(entryHash, vault.settings.timestampPref, {
        accessToken: auth.accessToken,
      });
      const updated = vault.entries.map((entry) =>
        entry.hash === entryHash ? { ...entry, timestamp } : entry,
      );
      await saveEntries(vault.key, vault.meta.vaultId, updated);
      vault.entries = updated;
      setEntries(updated);
    });
  }, [auth.accessToken, enqueue]);

  const exportBackup = useCallback(async (passphrase: string) => {
    const vault = open.current;
    if (!vault) throw new Error("Locked");
    const backup = await exportEncryptedBackup(vault, passphrase);
    return new Blob([JSON.stringify(backup)], { type: "application/json" });
  }, []);

  const restoreBackup = useCallback(async (passphrase: string, file: File, replace = false) => {
    return enqueue(async () => {
      const vault = open.current;
      if (!vault) {
        throw new RestoreError("Unlock the vault before restoring.", "PASSPHRASE");
      }
      const parsed = JSON.parse(await file.text()) as BackupFile;
      const reopened = await restoreFromBackup(vault, passphrase, parsed, replace ? "replace" : "apply");
      if (reopened.replacedSyncToken && reopened.replacedSyncToken !== reopened.syncToken && auth.accessToken) {
        await rotateSyncToken(reopened.meta.vaultId, reopened.replacedSyncToken, reopened.syncToken, {
          accessToken: auth.accessToken,
        });
      }
      publish(reopened);
      setStatus("unlocked");
    });
  }, [auth.accessToken, enqueue, publish]);

  const syncNow = useCallback(async (passphrase: string) => {
    const vault = open.current;
    if (!vault) throw new Error("Locked");
    if (!auth.accessToken) {
      return SIGN_IN_TO_SYNC;
    }
    const backup = await exportEncryptedBackup(vault, passphrase);
    const result = await uploadSnapshot(backup, {
      accessToken: auth.accessToken,
      vaultToken: vault.syncToken,
    });
    if (result.ok) {
      const next = { ...vault.settings, lastSyncAt: new Date().toISOString(), syncEnabled: true };
      await saveSettings(vault.key, vault.meta.vaultId, next);
      vault.settings = next;
      setSettings(next);
    }
    return result.message;
  }, [auth.accessToken]);

  const restoreFromCloud = useCallback(async (passphrase: string) => {
    if (!auth.accessToken) {
      throw new Error(SIGN_IN_TO_SYNC);
    }
    const token = setupGateRef.current.token();
    beginSetupWork();
    try {
      const backup = await downloadSnapshot({ accessToken: auth.accessToken });
      if (!backup) {
        throw new Error(NO_CLOUD_COPY);
      }
      if (!setupGateRef.current.isLive(token) || !stillSignedIn()) {
        setStatus("locked");
        return;
      }
      const vault = await openVaultFromBackup(passphrase, backup);
      if (!setupGateRef.current.isLive(token) || !stillSignedIn()) {
        lock();
        return;
      }
      publish(vault);
      if (!setupGateRef.current.isLive(token) || !stillSignedIn()) {
        lock();
        return;
      }
      setStatus("unlocked");
      notifyVaultPresent();
    } finally {
      endSetupWork();
    }
  }, [auth.accessToken, beginSetupWork, endSetupWork, lock, publish, stillSignedIn]);

  const value = useMemo<VaultContextValue>(
    () => ({
      status,
      error,
      meta,
      entries,
      children: kids,
      draft,
      settings,
      integrity,
      cloudCopy,
      setupInFlight,
      setup,
      restoreFromFileAtSetup,
      unlock,
      lock,
      persistDraft,
      addFiles,
      removeFile,
      fileUrl,
      seal,
      addChild,
      removeChild,
      saveSettings: saveSettingsCb,
      runIntegrity,
      exportPdf,
      exportRecord,
      exportBackup,
      restoreBackup,
      syncNow,
      restoreFromCloud,
      retryCloudCopy,
      retryTimestamp,
    }),
    [
      status,
      error,
      meta,
      entries,
      kids,
      draft,
      settings,
      integrity,
      cloudCopy,
      setupInFlight,
      setup,
      restoreFromFileAtSetup,
      unlock,
      lock,
      persistDraft,
      addFiles,
      removeFile,
      fileUrl,
      seal,
      addChild,
      removeChild,
      saveSettingsCb,
      runIntegrity,
      exportPdf,
      exportRecord,
      exportBackup,
      restoreBackup,
      syncNow,
      restoreFromCloud,
      retryCloudCopy,
      retryTimestamp,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export { emptyDraft };
