import { db } from "./db";
import {
  wallets,
  blocks,
  transactions,
  users as authUsers, // Import the Replit Auth table we are aliasing/using
  type User,
  type Wallet,
  type Block,
  type Transaction,
  type ChainStats
} from "@shared/schema";
import { eq, desc, sql, and, or } from "drizzle-orm";

export interface IStorage {
  // User & Auth
  getUser(id: string): Promise<User | undefined>;
  
  // Wallet
  getWalletByUserId(userId: string): Promise<Wallet | undefined>;
  getWalletByAddress(address: string): Promise<Wallet | undefined>;
  createWallet(userId: string, address: string, encryptedKey: string): Promise<Wallet>;
  updateWalletBalance(address: string, delta: number): Promise<void>;

  // Chain Data
  getLastBlock(): Promise<Block | undefined>;
  createBlock(block: Partial<Block>): Promise<Block>;
  getBlocks(limit: number): Promise<Block[]>;
  getBlockByHash(hash: string): Promise<Block | undefined>;
  
  // Transactions
  createTransaction(tx: Partial<Transaction>): Promise<Transaction>;
  getTransactionsByAddress(address: string): Promise<Transaction[]>;
  getRecentTransactions(limit: number): Promise<Transaction[]>;
}

export class DatabaseStorage implements IStorage {
  // User (from Replit Auth table)
  async getUser(id: string): Promise<User | undefined> {
    // Note: 'users' here refers to the table from shared/models/auth.ts
    // We need to import it properly in schema.ts or here.
    // Assuming schema.ts exports `users` as `authUsers` or similar.
    // Wait, in the previous `write` to `shared/schema.ts`, I imported `users as authUsers`.
    // I need to use `authUsers` here.
    const [user] = await db.select().from(authUsers).where(eq(authUsers.id, id));
    return user;
  }

  // Wallet
  async getWalletByUserId(userId: string): Promise<Wallet | undefined> {
    const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, userId));
    return wallet;
  }

  async getWalletByAddress(address: string): Promise<Wallet | undefined> {
    const [wallet] = await db.select().from(wallets).where(eq(wallets.address, address));
    return wallet;
  }

  async createWallet(userId: string, address: string, encryptedKey: string): Promise<Wallet> {
    const [wallet] = await db.insert(wallets).values({
      userId,
      address,
      encryptedKey,
      balance: 0,
      nonce: 0
    }).returning();
    return wallet;
  }

  async updateWalletBalance(address: string, delta: number): Promise<void> {
    await db.update(wallets)
      .set({ 
        balance: sql`${wallets.balance} + ${delta}`,
        nonce: sql`${wallets.nonce} + 1` 
      })
      .where(eq(wallets.address, address));
  }

  // Chain
  async getLastBlock(): Promise<Block | undefined> {
    const [block] = await db.select().from(blocks).orderBy(desc(blocks.height)).limit(1);
    return block;
  }

  async createBlock(block: Partial<Block>): Promise<Block> {
    const newBlock = await db.insert(blocks).values(block as any).returning();
    return newBlock[0];
  }

  async getBlocks(limit: number): Promise<Block[]> {
    return await db.select().from(blocks).orderBy(desc(blocks.height)).limit(limit);
  }

  async getBlockByHash(hash: string): Promise<Block | undefined> {
    const [block] = await db.select().from(blocks).where(eq(blocks.hash, hash));
    return block;
  }

  // Transactions
  async createTransaction(tx: Partial<Transaction>): Promise<Transaction> {
    const [newTx] = await db.insert(transactions).values(tx as any).returning();
    return newTx[0];
  }

  async getTransactionsByAddress(address: string): Promise<Transaction[]> {
    return await db.select().from(transactions)
      .where(or(eq(transactions.fromAddress, address), eq(transactions.toAddress, address)))
      .orderBy(desc(transactions.timestamp))
      .limit(50);
  }

  async getRecentTransactions(limit: number): Promise<Transaction[]> {
    return await db.select().from(transactions)
      .orderBy(desc(transactions.timestamp))
      .limit(limit);
  }
}

export const storage = new DatabaseStorage();
