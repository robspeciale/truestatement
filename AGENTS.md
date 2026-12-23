# AGENTS.md

## Project overview
TrueStatement is a private, single-user parenting record app (a phone-friendly PWA). You log events, attach files, and each saved entry is sealed into a SHA-256 hash chain: append-only, with corrections added beside the original. It has free independent timestamps (OpenTimestamps or a public RFC 3161 TSA), an integrity check, search, and a PDF export with a verification appendix. Data lives local-first in the browser (IndexedDB), with an end-to-end encrypted backup copy on a free hosted database. Stack: Next.js + TypeScript on Vercel. Open source; record-keeping only, not legal advice.

## Setup and build commands
- Install: `pnpm install`
- Dev server: `pnpm dev`
- Build: `pnpm build` (start with `pnpm start`)
- Env vars needed (names only): `RFC3161_TSA_URL`, `OTS_CALENDAR_URLS`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; source: Vercel env / local `.env.local` (never committed). See `.env.example`. All are optional; the app runs fully offline without them. Never put `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `NEXT_PUBLIC_` vars.

## Code style
- TypeScript strict. Formatter and linter: ESLint (`eslint-config-next`). Run `pnpm lint`.
- UI: Tailwind v4. Tokens in `src/app/tokens.css` + `src/app/tailwind-theme.css`. Presentational pieces in `src/components/ts`; screens compose them; logic stays in `src/lib`. Dark mode: `data-theme="dark"` from Appearance (system/light/dark).

## Testing
- Lint/typecheck: `pnpm lint` and `pnpm typecheck`
- Unit: `pnpm test` (Vitest). E2E: `pnpm test:e2e` (Playwright).
- Add or update tests for the code you change; all checks green before a PR.

## Security
- Never commit secrets, .env files, or real personal data. Use env vars and the secret store.
- The server only ever stores ciphertext and hashes; plaintext entries and files never leave the device unencrypted.
- Validate input at trust boundaries. Found a committed secret? Stop and report it; it needs rotating.
- `/api/sync` and `/api/stamp` use an in-memory per-IP rate limiter. Best effort only: not shared across instances, resets on restart. When Auth is configured, both require a verified session (401 if missing). Vault tables have RLS enabled with no client policies; `anon`/`authenticated` are revoked so PostgREST is 403.

## How to work (rules for agents)
1. Think first. Restate the task, state your assumptions, and ask when something is ambiguous instead of guessing. If a simpler approach exists, say so.
2. Simplest code that works. Write only what the task needs: no speculative features, options, or abstractions. If it could be half the size, make it half the size.
3. Surgical changes. Touch only lines the task requires; match the existing style; don't refactor, reformat, or "improve" unrelated code. Clean up only the leftovers your own change created.
4. Define a verifiable goal and check it. Before coding, decide what proves success (a failing test that should pass, a command output, a screenshot); loop until it does, and show that proof.

## PR and ship checklist
- Branch from the latest default branch; one task per branch. Title: `<area>: <summary>`.
- Before opening a PR: install, lint, typecheck, test, build all green locally.
- Secret check: `git diff --cached` shows no keys, tokens, passwords, .env files, or connection strings.
- PR body: what and why, how tested, proof (test output; screenshots for UI), risk level, rollback note.
- Wait for CI; fix red CI rather than merging around it. Address review comments.
- Deploy: previews fine after CI; production only with the owner's OK. After deploy, smoke-test the main path and note the commit. Broken production: roll back first, then investigate.
- Never: force-push the default branch or rewrite shared history; disable tests or checks to get green; add paid services, change billing, or touch DNS without approval.

## Gotchas
- 2026-11-28: Inspired by documented.co. Never copy its name, logo, or wording.
- UI polish is a follow-up. Tokens live in `src/app/globals.css`; keep logic out of presentational components.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
