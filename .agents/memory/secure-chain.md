---
name: Secure Chain Project
description: Key decisions, bugs fixed, and durable lessons for the Secure Chain blockchain dashboard
---

## System Address Bypass in Blockchain Engine

**Rule:** Any transaction from a "system" address (faucet, genesis, authority) must bypass wallet existence and balance checks in `createTransaction`.

**Why:** `0xFAUCET_RESERVE`, `0xGENESIS`, etc. do not exist as rows in the `wallets` table. Checking their balance throws "Sender wallet not found". The fix is a `SYSTEM_ADDRESSES` Set checked before validation and before the deduct SQL UPDATE.

**How to apply:** In `server/lib/blockchain.ts`, maintain `SYSTEM_ADDRESSES` and guard both the pre-check and the `UPDATE wallets SET balance = balance - amount` step.

## DB Schema Must Be Created Manually

**Rule:** `drizzle-kit push` requires interactive confirmation for column disambiguation. Create tables via direct SQL (`executeSql`) in the agent sandbox to avoid interactive prompts blocking deployment.

**Why:** Running `npx drizzle-kit push` on this project always prompts "Is updated_at column created or renamed?" and hangs. Use `CREATE TABLE IF NOT EXISTS` SQL directly.

## Sessions Table Is Required for Replit Auth

**Rule:** The `sessions` table (defined in `shared/models/auth.ts`) must exist in the DB before the app can authenticate any user. Without it, `/api/callback` returns 500 "relation sessions does not exist".

**Why:** `connect-pg-simple` stores sessions in this table. Must be created before the server handles OAuth callbacks.

## Error Handler Must Guard headersSent

**Rule:** The global Express error handler in `server/index.ts` must check `if (!res.headersSent)` before calling `res.json()`. Never `throw err` after sending a response.

**Why:** Auth middleware can send a redirect (302) then call `next(err)`, causing the error handler to try to set headers again → `ERR_HTTP_HEADERS_SENT`.

## Drizzle numeric() Columns Require String Values on Insert

**Rule:** When inserting into Drizzle columns defined as `numeric(precision, scale)`, pass `String(value)` not a raw JS number. TypeScript overload resolution fails with "No overload matches this call" if you pass a number.

**How to apply:** `String(Math.round(score * 100) / 100)` for all numeric inserts in risk-scorer.ts and defi-exploit-detector.ts.

## Startup Seeding Pattern

**Rule:** Seed initial data (incidents, risk scores) in an IIFE inside `registerRoutes` with a `getRecentScores(1)` guard — only seed if the table is empty. Wrap in try/catch so seeding failure never crashes the server.

## Security Lab Architecture

**5 backend engines live in `server/lib/`:**
- `defi-exploit-detector.ts` — Chainalysis-style exploit scanner, 15s heartbeat
- `mev-analyzer.ts` — mempool MEV opportunity engine with 7 strategies
- `risk-scorer.ts` — 6-dimension risk scoring (upgrade, admin, liquidity, reentrancy, oracle, complexity)
- `incident-graph.ts` — attack timeline & fund-flow incident records
- `event-stream-processor.ts` — HF event ingestion + auto-wallet provisioning

**Auto-wallet provisioning:** `provisionWallet(userId)` in event-stream-processor derives address via HMAC-SHA256, inserts 100 SEC genesis grant, emits WALLET_PROVISIONED event. Called via POST `/api/wallet/autoprovision` after login.

**New frontend routes:** `/security`, `/mev`, `/risk`, `/events` — all ProtectedRoute.

## Screenshot Tool Limitation with Replit Auth

**Why it appears broken:** The agent screenshot tool hits the app as an unauthenticated request, which Cloudflare blocks with "Sorry, you have been blocked". This is NOT a bug. Real logged-in Replit users see the full app.
