---
name: Secure Chain Project
description: Key decisions, bugs fixed, and durable lessons for the Secure Chain blockchain dashboard
---

## System Address Bypass in Blockchain Engine

**Rule:** Any transaction from a "system" address (faucet, genesis, authority) must bypass wallet existence and balance checks in `createTransaction`.

**Why:** `0xFAUCET_RESERVE`, `0xGENESIS`, etc. do not exist as rows in the `wallets` table. Checking their balance throws "Sender wallet not found". The fix is a `SYSTEM_ADDRESSES` Set checked before validation and before the deduct SQL update inside the DB transaction.

**How to apply:** In `server/lib/blockchain.ts`, maintain `SYSTEM_ADDRESSES` and guard both the pre-check and the `UPDATE wallets SET balance = balance - amount` step.

## DB Schema Must Be Created Manually

**Rule:** `drizzle-kit push` requires interactive confirmation for column disambiguation. Create tables via direct SQL (`executeSql`) in the agent sandbox to avoid interactive prompts blocking deployment.

**Why:** Running `npx drizzle-kit push` on this project always prompts "Is updated_at column created or renamed?" and hangs. Use `CREATE TABLE IF NOT EXISTS` SQL directly instead.

## Sessions Table Is Required for Replit Auth

**Rule:** The `sessions` table (defined in `shared/models/auth.ts`) must exist in the DB before the app can authenticate any user. Without it, `/api/callback` returns 500 "relation sessions does not exist".

**Why:** `connect-pg-simple` stores sessions in this table. It must be created before the server handles OAuth callbacks.

## Error Handler Must Guard headersSent

**Rule:** The global Express error handler in `server/index.ts` must check `if (!res.headersSent)` before calling `res.json()`. Never `throw err` after sending a response.

**Why:** Auth middleware can send a redirect (302) then call `next(err)`, causing the error handler to try to set headers again → `ERR_HTTP_HEADERS_SENT`.

## shared/routes.ts Import Hygiene

**Rule:** `shared/routes.ts` must not import symbols removed from `shared/schema.ts`. `insertUserSchema` was removed (user table is owned by Replit Auth); importing it causes a runtime crash.

**Why:** The auth user schema is managed by `shared/models/auth.ts` and the insert schema is intentionally not exported to prevent external mutation.

## Screenshot Tool Limitation with Replit Auth

**Why it appears broken:** The agent screenshot tool hits the app as an unauthenticated request. Replit Auth redirects to `/api/login` → Cloudflare blocks the external screenshotter with "Sorry, you have been blocked". This is NOT a bug. Real logged-in Replit users see the full app.
