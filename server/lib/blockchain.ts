import { db } from "../db";
import { blocks, transactions, wallets, type Block, type Transaction, type InsertTransaction } from "@shared/schema";
import { eq, desc, sql } from "drizzle-orm";
import crypto from "crypto";

export class Blockchain {
  private static instance: Blockchain;
  
  private constructor() {}

  public static getInstance(): Blockchain {
    if (!Blockchain.instance) {
      Blockchain.instance = new Blockchain();
    }
    return Blockchain.instance;
  }

  public async getChainStats() {
    const [lastBlock] = await db.select().from(blocks).orderBy(desc(blocks.height)).limit(1);
    const [txCount] = await db.select({ count: sql<number>`count(*)` }).from(transactions);
    const [supply] = await db.select({ sum: sql<number>`sum(${wallets.balance})` }).from(wallets);

    return {
      height: lastBlock?.height || 0,
      circulatingSupply: supply?.sum || 0,
      transactionCount: Number(txCount?.count || 0),
      lastBlockTime: lastBlock?.timestamp ? new Date(lastBlock.timestamp) : null,
      tps: 0, // In a real system, calculate over a sliding window
    };
  }

  // System addresses that bypass normal sender validation (faucet, genesis, authority)
  private readonly SYSTEM_ADDRESSES = new Set([
    "0xFAUCET_RESERVE",
    "0xGENESIS",
    "0xAUTHORITY_NODE_01",
  ]);

  public async createTransaction(txData: InsertTransaction): Promise<Transaction> {
    const isSystemSender = this.SYSTEM_ADDRESSES.has(txData.fromAddress);

    // 1. Validate Balance (Double Spend Check) — skip for system addresses
    if (!isSystemSender) {
      const [senderWallet] = await db.select().from(wallets).where(eq(wallets.address, txData.fromAddress));
      if (!senderWallet) throw new Error("Sender wallet not found");
      if (senderWallet.balance < txData.amount) throw new Error("Insufficient funds");
    }

    // 2. Execute State Change (Atomic)
    return await db.transaction(async (tx) => {
      // Deduct from sender (skip for system addresses — they have no DB wallet)
      if (!isSystemSender) {
        await tx.update(wallets)
          .set({ balance: sql`${wallets.balance} - ${txData.amount}`, nonce: sql`${wallets.nonce} + 1` })
          .where(eq(wallets.address, txData.fromAddress));
      }

      // Credit to receiver
      const [receiverWallet] = await tx.select().from(wallets).where(eq(wallets.address, txData.toAddress));
      if (receiverWallet) {
        await tx.update(wallets)
          .set({ balance: sql`${wallets.balance} + ${txData.amount}` })
          .where(eq(wallets.address, txData.toAddress));
      }

      // Record Transaction
      const [newTx] = await tx.insert(transactions).values({
        ...txData,
        hash: this.calculateTxHash(txData),
        timestamp: new Date(),
        status: "confirmed" // Instant finality for this implementation
      }).returning();

      return newTx;
    });
  }

  public async mineBlock(minerAddress: string): Promise<Block> {
    const [lastBlock] = await db.select().from(blocks).orderBy(desc(blocks.height)).limit(1);
    const parentHash = lastBlock?.hash || "0".repeat(64);
    const height = (lastBlock?.height || 0) + 1;

    // In a real chain, we'd select pending txs here. 
    // Since we auto-confirm txs in createTransaction (Proof of Authority style), 
    // we just checkpoint them into a block or create an empty heartbeat block.
    
    // For this "Live" implementation, we will fetch recent unblocked transactions?
    // Or simpler: The block is just a heartbeat that "finalizes" the state.
    
    const blockData = {
      height,
      parentHash,
      minerAddress,
      timestamp: new Date(),
      transactionCount: 0, // simplified
      size: 0,
      nonce: crypto.randomBytes(4).toString('hex'),
    };

    const hash = this.calculateBlockHash(blockData);
    
    const [newBlock] = await db.insert(blocks).values({
      ...blockData,
      hash,
    }).returning();

    return newBlock;
  }

  private calculateTxHash(tx: InsertTransaction): string {
    const data = `${tx.fromAddress}${tx.toAddress}${tx.amount}${Date.now()}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private calculateBlockHash(block: any): string {
    const data = `${block.height}${block.parentHash}${block.minerAddress}${block.timestamp.getTime()}${block.nonce}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }
}

export const chain = Blockchain.getInstance();
