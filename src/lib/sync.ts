import { isBackupFile } from "./backup-file";
import type { BackupFile } from "./types";

export interface SyncResult {
  ok: boolean;
  message: string;
}

export interface SyncAuth {
  accessToken: string;
  vaultToken?: string;
}

function authHeaders(auth: SyncAuth): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${auth.accessToken}`,
    ...(auth.vaultToken ? { "x-vault-token": auth.vaultToken } : {}),
  };
}

export async function uploadSnapshot(backup: BackupFile, auth: SyncAuth): Promise<SyncResult> {
  const body = new Blob([JSON.stringify(backup)], { type: "application/json" });
  const init = await fetch("/api/sync", {
    method: "POST",
    credentials: "include",
    headers: authHeaders(auth),
    body: JSON.stringify({ action: "upload-url", vaultId: backup.vaultId, size: body.size }),
  });
  if (init.status === 501) {
    return { ok: false, message: "Online copy is not configured on this server." };
  }
  if (init.status === 401) {
    return { ok: false, message: "Sign in to save an encrypted copy on other devices." };
  }
  if (!init.ok) {
    return { ok: false, message: "Could not start sync." };
  }
  const { uploadUrl, token } = (await init.json()) as { uploadUrl: string; token?: string };
  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body,
  });
  if (!put.ok) {
    return { ok: false, message: "Could not start sync." };
  }
  const commit = await fetch("/api/sync", {
    method: "POST",
    credentials: "include",
    headers: authHeaders(auth),
    body: JSON.stringify({
      action: "commit",
      vaultId: backup.vaultId,
      size: body.size,
    }),
  });
  if (!commit.ok) {
    return { ok: false, message: "Could not start sync." };
  }
  return { ok: true, message: "Encrypted copy saved." };
}

export async function rotateSyncToken(
  vaultId: string,
  previousToken: string,
  nextToken: string,
  auth: SyncAuth,
): Promise<boolean> {
  const response = await fetch("/api/sync", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${auth.accessToken}`,
      "x-vault-token": previousToken,
    },
    body: JSON.stringify({ action: "rotate-token", vaultId, token: nextToken }),
  });
  if (response.status === 501) {
    return true;
  }
  return response.ok;
}

/** True when this signed-in account already has a bound encrypted copy. Does not download it. */
export async function hasCloudSnapshot(auth: SyncAuth): Promise<boolean> {
  const response = await fetch("/api/sync", {
    credentials: "include",
    headers: { Authorization: `Bearer ${auth.accessToken}` },
  });
  if (response.status === 404) {
    return false;
  }
  if (!response.ok) {
    throw new Error("Could not check the encrypted copy.");
  }
  return true;
}

export async function downloadSnapshot(auth: SyncAuth, vaultId?: string): Promise<BackupFile | null> {
  const query = vaultId ? `?vaultId=${encodeURIComponent(vaultId)}` : "";
  const response = await fetch(`/api/sync${query}`, {
    credentials: "include",
    headers: { Authorization: `Bearer ${auth.accessToken}` },
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error("Could not download the encrypted copy.");
  }
  let data: { downloadUrl?: string; backup?: unknown };
  try {
    data = (await response.json()) as { downloadUrl?: string; backup?: unknown };
  } catch {
    throw new Error("Could not download the encrypted copy.");
  }
  if (data.backup) {
    if (!isBackupFile(data.backup)) {
      throw new Error("Could not download the encrypted copy.");
    }
    return data.backup;
  }
  if (!data.downloadUrl || typeof data.downloadUrl !== "string") {
    return null;
  }
  const file = await fetch(data.downloadUrl);
  if (!file.ok) {
    throw new Error("Could not download the encrypted copy.");
  }
  let parsed: unknown;
  try {
    parsed = await file.json();
  } catch {
    throw new Error("Could not download the encrypted copy.");
  }
  if (!isBackupFile(parsed)) {
    throw new Error("Could not download the encrypted copy.");
  }
  return parsed;
}
