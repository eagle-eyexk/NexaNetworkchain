import { pgTable, text, serial, integer, boolean, timestamp, jsonb, bigint, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";
import { users as authUsers } from "./models/auth"; // Import Replit Auth users

// Re-export auth users for use in other files
export { users } from "./models/auth";

// === TABLE DEFINITIONS ===

// We use the Replit Auth 'users' table as the source of truth.
// We DO NOT define a separate 'users' table here to avoid conflict.
// Instead, we reference authUsers.

// Wallets (The "Sovereign Identity" on chain)
export const wallets = pgTable("wallets", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => authUsers.id).notNull(), // Link to Replit Auth User ID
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
  blockHeight: integer("block_height"), // Optional until mined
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
// Define relations for the Auth Users if needed, but we mostly care about Wallet -> User
export const walletRelations = relations(wallets, ({ one }) => ({
  user: one(authUsers, {
    fields: [wallets.userId],
    references: [authUsers.id],
  }),
}));

// === SCHEMAS ===
// export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true }); // No longer needed
export const insertWalletSchema = createInsertSchema(wallets).omit({ id: true, createdAt: true, balance: true, nonce: true });
export const insertTransactionSchema = createInsertSchema(transactions).omit({ id: true, hash: true, timestamp: true, blockHeight: true, status: true });

// === TYPES ===
export type User = typeof authUsers.$inferSelect; // Use Auth User type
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
