import { pgTable, text, serial, integer, boolean, timestamp, jsonb, bigint } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

// === TABLE DEFINITIONS ===

// Users (Linked to Replit Auth)
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  email: text("email"),
  createdAt: timestamp("created_at").defaultNow(),
  isAdmin: boolean("is_admin").default(false),
});

// Wallets (The "Sovereign Identity" on chain)
export const wallets = pgTable("wallets", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  address: text("address").notNull().unique(), // Public Key / Address
  encryptedKey: text("encrypted_key").notNull(), // Private Key (Simulation)
  balance: bigint("balance", { mode: "number" }).default(0).notNull(), // SEC Balance
  nonce: integer("nonce").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Blocks (The Ledger)
export const blocks = pgTable("blocks", {
  id: serial("id").primaryKey(),
  height: integer("height").notNull().unique(),
  hash: text("hash").notNull().unique(),
  parentHash: text("parent_hash").notNull(),
  minerAddress: text("miner_address"), // Could be system or user
  timestamp: timestamp("timestamp").defaultNow(),
  transactionCount: integer("transaction_count").default(0),
  size: integer("size").default(0),
  nonce: text("nonce").default("0"),
});

// Transactions
export const transactions = pgTable("transactions", {
  id: serial("id").primaryKey(),
  hash: text("hash").notNull().unique(),
  blockHeight: integer("block_height").references(() => blocks.height),
  fromAddress: text("from_address").notNull(),
  toAddress: text("to_address").notNull(),
  amount: bigint("amount", { mode: "number" }).notNull(),
  fee: bigint("fee", { mode: "number" }).default(0),
  type: text("type").notNull().default("transfer"), // transfer, contract, vote
  status: text("status").notNull().default("pending"), // pending, confirmed, failed
  timestamp: timestamp("timestamp").defaultNow(),
  data: jsonb("data"), // For contract calls or messages
});

// Contracts (Smart Contracts simulation)
export const contracts = pgTable("contracts", {
  id: serial("id").primaryKey(),
  address: text("address").notNull().unique(),
  ownerAddress: text("owner_address").notNull(),
  code: text("code").notNull(), // Simulation code
  state: jsonb("state").default({}),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// === RELATIONS ===
export const userRelations = relations(users, ({ one }) => ({
  wallet: one(wallets, {
    fields: [users.id],
    references: [wallets.userId],
  }),
}));

export const walletRelations = relations(wallets, ({ one }) => ({
  user: one(users, {
    fields: [wallets.userId],
    references: [users.id],
  }),
}));

// === SCHEMAS ===
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export const insertWalletSchema = createInsertSchema(wallets).omit({ id: true, createdAt: true, balance: true, nonce: true });
export const insertTransactionSchema = createInsertSchema(transactions).omit({ id: true, hash: true, timestamp: true, blockHeight: true, status: true });

// === TYPES ===
export type User = typeof users.$inferSelect;
export type Wallet = typeof wallets.$inferSelect;
export type Block = typeof blocks.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Contract = typeof contracts.$inferSelect;

export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type CreateTransactionRequest = {
  toAddress: string;
  amount: number;
  type?: "transfer" | "vote" | "contract";
  data?: any;
};

export type ChainStats = {
  height: number;
  circulatingSupply: number;
  transactionCount: number;
  lastBlockTime: Date | null;
  tps: number;
};
