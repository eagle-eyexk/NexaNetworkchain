/**
 * NEXA Network — Proof-of-Work Mining Engine
 *
 * Algorithm: SHA-256 double hash (SHA256d) — same as Bitcoin's block mining
 *
 * Challenge generation:
 *   challenge = SHA256(parentBlockHash ∥ blockHeight ∥ minerAddress ∥ timestamp)
 *
 * Validation:
 *   proof = SHA256(SHA256(challenge ∥ nonce))
 *   valid iff proof.startsWith("0".repeat(difficulty))
 *
 * Reward schedule (halving every 10,000 blocks):
 *   epoch = floor(blockHeight / 10000)
 *   reward = floor(50_000 / 2^epoch)  [in NEXA tokens, smallest unit]
 *
 * Difficulty adjustment: every 100 blocks, target 15s average block time.
 */

import crypto from "crypto";
import { db } from "../db";
import { blocks, wallets, transactions } from "@shared/schema";
import { eq, desc, sql } from "drizzle-orm";

const BLOCKS_PER_HALVING = 10_000;
const INITIAL_REWARD = 50_000; // in NEXA base units
const WORK_TTL_SECONDS = 120;  // work units expire after 2 minutes

export interface WorkUnit {
  workId: string;
  challenge: string;
  difficulty: number;
  reward: number;
  blockHeight: number;
  expiresAt: number; // unix timestamp
}

export interface MiningResult {
  valid: boolean;
  reward?: number;
  proof?: string;
  message?: string;
}

// ─── Reward Calculation ────────────────────────────────────────────────────

export function calculateBlockReward(blockHeight: number): number {
  const epoch = Math.floor(blockHeight / BLOCKS_PER_HALVING);
  return Math.floor(INITIAL_REWARD / Math.pow(2, epoch));
}

// ─── Challenge Generation ──────────────────────────────────────────────────

function sha256d(input: string): string {
  const first = crypto.createHash("sha256").update(input).digest();
  return crypto.createHash("sha256").update(first).digest("hex");
}

export function generateChallenge(
  parentHash: string,
  blockHeight: number,
  minerAddress: string
): string {
  const ts = Date.now().toString();
  return sha256d(`${parentHash}:${blockHeight}:${minerAddress}:${ts}`);
}

// ─── Proof Validation ─────────────────────────────────────────────────────

export function validateProof(
  challenge: string,
  nonce: string,
  difficulty: number
): boolean {
  const proof = sha256d(challenge + nonce);
  const target = "0".repeat(difficulty);
  return proof.startsWith(target);
}

export function computeProof(challenge: string, nonce: string): string {
  return sha256d(challenge + nonce);
}

// ─── Difficulty Engine ────────────────────────────────────────────────────

export async function getCurrentDifficulty(): Promise<number> {
  // Base difficulty = 3 zeros; adjusts by ±1 based on recent block time
  const recentBlocks = await db
    .select()
    .from(blocks)
    .orderBy(desc(blocks.height))
    .limit(10);

  if (recentBlocks.length < 2) return 3;

  const newest = new Date(recentBlocks[0].timestamp!).getTime();
  const oldest = new Date(recentBlocks[recentBlocks.length - 1].timestamp!).getTime();
  const avgMs = (newest - oldest) / (recentBlocks.length - 1);
  const TARGET_MS = 15_000; // 15 second target

  if (avgMs < TARGET_MS * 0.7) return 4; // too fast → harder
  if (avgMs > TARGET_MS * 1.5) return 2; // too slow → easier
  return 3;
}

// ─── Work Unit Generation ─────────────────────────────────────────────────

export async function generateWorkUnit(minerAddress: string): Promise<WorkUnit> {
  const [lastBlock] = await db
    .select()
    .from(blocks)
    .orderBy(desc(blocks.height))
    .limit(1);

  const blockHeight = (lastBlock?.height || 0) + 1;
  const parentHash = lastBlock?.hash || "0".repeat(64);
  const difficulty = await getCurrentDifficulty();
  const reward = calculateBlockReward(blockHeight);

  const challenge = generateChallenge(parentHash, blockHeight, minerAddress);
  const workId = crypto.randomUUID();
  const expiresAt = Math.floor(Date.now() / 1000) + WORK_TTL_SECONDS;

  return { workId, challenge, difficulty, reward, blockHeight, expiresAt };
}

// ─── Work Submission & Reward ─────────────────────────────────────────────

export async function submitWork(
  workUnit: WorkUnit,
  nonce: string,
  minerAddress: string
): Promise<MiningResult> {
  // Expiry check
  if (Math.floor(Date.now() / 1000) > workUnit.expiresAt) {
    return { valid: false, message: "Work unit expired. Request a new one." };
  }

  // Validate proof
  if (!validateProof(workUnit.challenge, nonce, workUnit.difficulty)) {
    return { valid: false, message: "Invalid proof of work." };
  }

  const proof = computeProof(workUnit.challenge, nonce);

  // Credit reward to miner's wallet
  const [wallet] = await db.select().from(wallets).where(eq(wallets.address, minerAddress));
  if (!wallet) {
    return { valid: false, message: "Miner wallet not found." };
  }

  // Atomic reward credit + transaction record
  await db.transaction(async (tx) => {
    await tx
      .update(wallets)
      .set({ balance: sql`${wallets.balance} + ${workUnit.reward}` })
      .where(eq(wallets.address, minerAddress));

    await tx.insert(transactions).values({
      hash: proof.substring(0, 64),
      fromAddress: "0xMINING_REWARD_POOL",
      toAddress: minerAddress,
      amount: workUnit.reward,
      fee: 0,
      type: "mining_reward",
      status: "confirmed",
      timestamp: new Date(),
      data: {
        workId: workUnit.workId,
        blockHeight: workUnit.blockHeight,
        difficulty: workUnit.difficulty,
        nonce,
        proof: proof.substring(0, 16) + "...",
      },
    });
  });

  return { valid: true, reward: workUnit.reward, proof };
}
