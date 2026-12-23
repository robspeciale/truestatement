import Dexie, { type EntityTable } from "dexie";
import { recordAad } from "./aad";
import {
  decryptBytes,
  decryptJson,
  encryptBytes,
  encryptJson,
  rebindAad,
  type EncryptedBlob,
} from "./crypto";
import { utf8Decode } from "./bytes";
import { FILE_CHUNK_BYTES } from "./files";
import type { Child, Draft, SealedEntry, Settings, VaultMeta } from "./types";

interface EncryptedRow {
  id: string;
  ivBase64: string;
  ciphertextBase64: string;
  legacy?: boolean;
}

interface FileRecord {
  id: string;
  chunkSize: number;
  chunks: EncryptedBlob[];
}

class TrueStatementDB extends Dexie {
  meta!: EntityTable<VaultMeta, "vaultId">;
  records!: EntityTable<EncryptedRow, "id">;
  files!: EntityTable<FileRecord, "id">;

  constructor() {
    super("truestatement");
    this.version(1).stores({
      meta: "vaultId",
      records: "id",
      files: "id",
    });
  }
}

const db = new TrueStatementDB();

const KEYS = {
  entries: "entries",
  children: "children",
  draft: "draft",
  settings: "settings",
} as const;

export async function loadMeta(): Promise<VaultMeta | undefined> {
  return db.meta.toCollection().first();
}

export async function saveMeta(meta: VaultMeta): Promise<void> {
  await db.meta.clear();
  await db.meta.put(meta);
}

export class VaultExistsError extends Error {
  constructor(message = "A vault already exists on this device. Unlock it instead.") {
    super(message);
    this.name = "VaultExistsError";
  }
}

/** First-time setup only. Refuses if another tab already wrote meta. */
export async function insertMetaExclusive(meta: VaultMeta): Promise<void> {
  await db.transaction("rw", db.meta, async () => {
    const existing = await db.meta.toCollection().first();
    if (existing) {
      throw new VaultExistsError();
    }
    await db.meta.put(meta);
  });
}

async function putRecord(id: string, blob: EncryptedBlob): Promise<void> {
  await db.records.put({ id, ...blob });
}

async function getRecord(id: string): Promise<EncryptedBlob | undefined> {
  const row = await db.records.get(id);
  if (!row) {
    return undefined;
  }
  return { ivBase64: row.ivBase64, ciphertextBase64: row.ciphertextBase64, legacy: row.legacy };
}

async function readJsonRecord<T>(
  key: CryptoKey,
  vaultId: string,
  id: string,
  legacy: boolean,
): Promise<T | undefined> {
  const blob = await getRecord(id);
  if (!blob) {
    return undefined;
  }
  if (legacy || blob.legacy) {
    const upgraded = await rebindAad(key, blob, aad(vaultId, id));
    await putRecord(id, upgraded.blob);
    return JSON.parse(utf8Decode(upgraded.plaintext)) as T;
  }
  return decryptJson<T>(key, blob, aad(vaultId, id));
}

function aad(vaultId: string, recordId: string): Uint8Array {
  return recordAad(vaultId, recordId);
}

export async function saveEntries(
  key: CryptoKey,
  vaultId: string,
  entries: SealedEntry[],
): Promise<void> {
  await putRecord(KEYS.entries, await encryptJson(key, entries, aad(vaultId, KEYS.entries)));
}

export async function loadEntries(
  key: CryptoKey,
  vaultId: string,
  legacy = false,
): Promise<SealedEntry[]> {
  return (await readJsonRecord<SealedEntry[]>(key, vaultId, KEYS.entries, legacy)) ?? [];
}

export async function saveChildren(key: CryptoKey, vaultId: string, children: Child[]): Promise<void> {
  await putRecord(KEYS.children, await encryptJson(key, children, aad(vaultId, KEYS.children)));
}

export async function loadChildren(key: CryptoKey, vaultId: string, legacy = false): Promise<Child[]> {
  return (await readJsonRecord<Child[]>(key, vaultId, KEYS.children, legacy)) ?? [];
}

export async function saveDraft(key: CryptoKey, vaultId: string, draft: Draft | null): Promise<void> {
  if (!draft) {
    await db.records.delete(KEYS.draft);
    return;
  }
  await putRecord(KEYS.draft, await encryptJson(key, draft, aad(vaultId, KEYS.draft)));
}

export async function loadDraft(key: CryptoKey, vaultId: string, legacy = false): Promise<Draft | null> {
  return (await readJsonRecord<Draft>(key, vaultId, KEYS.draft, legacy)) ?? null;
}

export async function saveSettings(key: CryptoKey, vaultId: string, settings: Settings): Promise<void> {
  await putRecord(KEYS.settings, await encryptJson(key, settings, aad(vaultId, KEYS.settings)));
}

export async function loadSettings(key: CryptoKey, vaultId: string, legacy = false): Promise<Settings> {
  return (
    (await readJsonRecord<Settings>(key, vaultId, KEYS.settings, legacy)) ?? {
      displayName: "",
      syncEnabled: false,
      timestampPref: "opentimestamps",
    }
  );
}

export async function saveFile(
  key: CryptoKey,
  vaultId: string,
  id: string,
  data: Blob | Uint8Array,
): Promise<void> {
  const blob = data instanceof Uint8Array ? new Blob([data as BlobPart]) : data;
  const extra = aad(vaultId, id);
  const chunks: EncryptedBlob[] = [];
  for (let start = 0; start < blob.size; start += FILE_CHUNK_BYTES) {
    const slice = new Uint8Array(
      await blob.slice(start, Math.min(start + FILE_CHUNK_BYTES, blob.size)).arrayBuffer(),
    );
    chunks.push(await encryptBytes(key, slice, extra));
  }
  await db.files.put({ id, chunkSize: FILE_CHUNK_BYTES, chunks });
}

export async function loadFile(
  key: CryptoKey,
  vaultId: string,
  id: string,
  legacy = false,
): Promise<Uint8Array | undefined> {
  const row = await db.files.get(id);
  if (!row) {
    return undefined;
  }
  const extra = aad(vaultId, id);
  const parts: Uint8Array[] = [];
  let total = 0;
  let upgraded = false;
  for (const chunk of row.chunks) {
    if (legacy || chunk.legacy) {
      const rebound = await rebindAad(key, chunk, extra);
      parts.push(rebound.plaintext);
      total += rebound.plaintext.length;
      upgraded = true;
    } else {
      const bytes = await decryptBytes(key, chunk, extra);
      parts.push(bytes);
      total += bytes.length;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  if (upgraded) {
    await saveFile(key, vaultId, id, out);
  }
  return out;
}

export async function deleteFile(id: string): Promise<void> {
  await db.files.delete(id);
}

export async function listFileIds(): Promise<string[]> {
  return db.files.toCollection().primaryKeys() as Promise<string[]>;
}

export async function clearFiles(): Promise<void> {
  await db.files.clear();
}

export async function wipeLocalData(): Promise<void> {
  await db.delete();
}

export { db };
