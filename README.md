# TrueStatement

A private, single-user parenting record. You log what happened, attach files, and each save is sealed into a SHA-256 hash chain. Records are append-only: a correction is a new sealed entry beside the original.

**Record-keeping only. Not legal advice.**

This is open source software for keeping your own notes. It is not a court filing system, not legal advice, and not affiliated with any commercial journaling product.

## Features (v1)

- Passphrase lock. The passphrase derives an AES-GCM key with PBKDF2 (Web Crypto). Everything is encrypted in IndexedDB. Optional email/password sign-in (Supabase Auth) is invite-only and uses a separate account password so you can open the same encrypted copy on another phone without copying a Vault ID. Resetting the account password cannot decrypt sealed records.
- Entries: what happened, category, optional child, people, time, optional place, incident flag, optional import mark.
- Backdated entries (event time more than about 15 minutes before seal time) require an on-screen attestation and typed name or initials. That attestation is hashed with the entry.
- Optional attachments: audio, spreadsheets, images, documents, and PDFs. Each file is SHA-256 hashed, encrypted in 1 MB chunks, and listed in the seal.
- Independent timestamps via OpenTimestamps (free, no API key) or an optional public RFC 3161 TSA. Proofs are stored, but status is **unverified, check externally** until a real signature / Bitcoin attestation is verified. The app never marks them confirmed on its own.
- Integrity check recomputes the chain, file hashes, and timestamp proofs.
- Client-side PDF export with a cover, entries, embedded images, and a verification appendix.
- Optional encrypted online copy (ciphertext only) and an encrypted backup file.
- Phone-friendly PWA. Works fully offline. Sync is opt-in.

A forgotten passphrase means unrecoverable data. There is no reset.

## Setup

```bash
pnpm install
cp .env.example .env.local   # optional; the app runs without it
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

## Attachment limits

- Allowed types: audio (`mp3`, `m4a`, `aac`, `wav`, `ogg`, `amr`, `opus`, `webm`, `caf`, `3gp`), spreadsheets (`xlsx`, `xls`, `csv`, `ods`, `numbers`), images (`jpg`, `png`, `heic`, `webp`, `gif`), documents (`docx`, `doc`, `txt`, `rtf`, `odt`, `pages`), and PDFs.
- Max **25 MB** per file, **10 files** per entry. Files are read and encrypted in **1 MB** chunks.
- The file picker accepts the phone share sheet and Files app (`accept` covers those types). Installing the PWA also registers a share target.
- File dates from the device are stored and labeled **unverified**.
- PDF export embeds JPEG/PNG images and lists every other file (name, type, size, hash; audio includes duration). Originals stay in the encrypted backup.

## Environment variables

Names only; never commit values. See `.env.example`.

| Name | Purpose |
| --- | --- |
| `RFC3161_TSA_URL` | Optional public RFC 3161 timestamp authority (for example `https://freetsa.org/tsr`) |
| `OTS_CALENDAR_URLS` | Optional comma-separated OpenTimestamps calendars; defaults to the public calendars |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional. Public Supabase project URL (browser). Same value as `SUPABASE_URL`. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Optional. Browser publishable key (`sb_publishable_...`). Never a secret. |
| `SUPABASE_URL` | Optional. Server project URL for encrypted online copy |
| `SUPABASE_SECRET_KEY` | Server-only secret (`sb_secret_...`). Used by `/api/sync`. Never `NEXT_PUBLIC_`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only legacy alias for the secret key |

The Next.js server never sees plaintext entries or files. Sync is optional.

## Optional encrypted online copy

Do not create a cloud project until you want sync.

1. Create a free [Supabase](https://supabase.com) project.
2. Run `supabase/schema.sql` in the SQL editor (or `supabase/migrations/20251223_vault_owners.sql` on an existing project). This creates `vault_owners`, adds `user_id` columns, and enables RLS with **no client policies**. `anon` and `authenticated` are revoked (direct PostgREST is 403). `/api/sync` writes with the server secret key.
3. In Auth settings, enable email/password and turn off public sign-ups. Invite users from the dashboard. Add redirect URLs: `https://your-domain/auth/callback`, `/auth/confirm`, and `/auth/update-password` (plus `http://localhost:3000/...` for local).
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) in Vercel (or `.env.local`).
5. In the app, You → sign in (invited users only) → enable the encrypted online copy → Sync now. On a new phone, sign in, then enter the **vault passphrase** to open the copy.

Until those env vars exist, `/api/sync` returns 501 and the app stays local-only. When they exist, `/api/sync` requires a signed-in Supabase session and fails closed (401) without one. `/api/stamp` stays open when Auth is unset (offline timestamps); when Auth is configured it also requires a session and returns 401 without one.

`/api/sync` and `/api/stamp` apply an in-memory per-IP rate limit (30 requests / 15 minutes). It is best effort: it lives in that server process only, resets on deploy, and is not shared across instances.

## Deploy (Vercel free tier)

This repo is not deployed by agents. When you are ready:

1. Import the GitHub repo into Vercel (Hobby).
2. Set env vars from the table above if you want timestamps via RFC 3161 or sync. OpenTimestamps works without keys.
3. Deploy. After the first production deploy, open the site on your phone, add to Home Screen, and create the vault.
4. Smoke-test: create an entry with a photo, run integrity, export a PDF.

No paid services are required.

## Self-hosting

Any Node host that can run `pnpm build && pnpm start` works. Keep env vars on the server. Client data still lives in the browser until you opt into sync.

## Disclaimer

TrueStatement is a personal record-keeping tool. It does not provide legal advice, does not guarantee admissibility of records, and does not replace professional counsel.
