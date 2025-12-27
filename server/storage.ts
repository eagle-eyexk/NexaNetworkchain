import { db } from "./db";
import {
  users,
  wallets,
  blocks,
  transactions,
  type User,
  type InsertUser,
  type Wallet,
  type Block,
  type Transaction,
  type ChainStats
} from "@shared/schema";
import { eq, desc, sql, and, or } from "drizzle-orm";

export interface IStorage {
  // User & Auth
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Wallet
  getWallet(userId: number): Promise<Wallet | undefined>;
  getWalletByAddress(address: string): Promise<Wallet | undefined>;
  createWallet(userId: number, address: string, encryptedKey: string): Promise<Wallet>;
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
  
  // Stats
  getChainStats(): Promise<ChainStats>;
}

export class DatabaseStorage implements IStorage {
  // User
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  // Wallet
  async getWallet(userId: number): Promise<Wallet | undefined> {
    const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, userId));
    return wallet;
  }

  async getWalletByAddress(address: string): Promise<Wallet | undefined> {
    const [wallet] = await db.select().from(wallets).where(eq(wallets.address, address));
    return wallet;
  }

  async createWallet(userId: number, address: string, encryptedKey: string): Promise<Wallet> {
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
    // Force required fields for TS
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

  // Stats
  async getChainStats(): Promise<ChainStats> {
    const lastBlock = await this.getLastBlock();
    const [txCount] = await db.select({ count: sql<number>`count(*)` }).from(transactions);
    
    // Calculate circulating supply (sum of all wallet balances)
    const [supply] = await db.select({ sum: sql<number>`sum(${wallets.balance})` }).from(wallets);

    return {
      height: lastBlock?.height || 0,
      circulatingSupply: supply?.sum || 0,
      transactionCount: Number(txCount?.count || 0),
      lastBlockTime: lastBlock?.timestamp ? new Date(lastBlock.timestamp) : null,
      tps: 0, // Calculated dynamically in memory if needed
    };
  }
}

export const storage = new DatabaseStorage();
