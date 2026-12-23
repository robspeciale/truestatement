import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const FILES = [
  "supabase/schema.sql",
  "supabase/migrations/20251223_vault_owners.sql",
] as const;

const TABLES = ["vault_owners", "vault_auth", "vault_snapshots"] as const;

const CLIENT_POLICIES = [
  "vault_snapshots_select",
  "vault_snapshots_insert",
  "vault_snapshots_update",
  "vault_auth_select",
  "vault_auth_insert",
  "vault_auth_update",
  "vault_owners_select",
  "vault_owners_insert",
] as const;

describe("vault table PostgREST surface", () => {
  for (const file of FILES) {
    it(`${file} revokes client roles and drops authenticated policies`, () => {
      const sql = readFileSync(file, "utf8");
      expect(sql).toMatch(
        /revoke all on table public\.vault_owners,\s*public\.vault_auth,\s*public\.vault_snapshots from authenticated;/i,
      );
      expect(sql).toMatch(
        /revoke all on table public\.vault_owners,\s*public\.vault_auth,\s*public\.vault_snapshots from anon;/i,
      );
      expect(sql).not.toMatch(/grant\s+(select|insert|update|all).*\bto authenticated\b/i);
      expect(sql).not.toMatch(/create policy\b/i);
      for (const table of TABLES) {
        expect(sql).toContain(`alter table public.${table} enable row level security;`);
      }
      for (const policy of CLIENT_POLICIES) {
        expect(sql).toMatch(new RegExp(`drop policy if exists ${policy} on public\\.\\w+;`, "i"));
      }
    });
  }
});
