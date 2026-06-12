import { pgTable, text, serial, integer, boolean, timestamp, jsonb, bigint, varchar, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";
import { users as authUsers } from "./models/auth";

export { users } from "./models/auth";

// ─── Wallets ───────────────────────────────────────────────────────────────
export const wallets = pgTable("wallets", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => authUsers.id).notNull(),
  address: text("address").notNull().unique(),
  encryptedKey: text("encrypted_key").notNull(),
  balance: bigint("balance", { mode: "number" }).default(0).notNull(),
  nonce: integer("nonce").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// ─── Blocks ────────────────────────────────────────────────────────────────
export const blocks = pgTable("blocks", {
  id: serial("id").primaryKey(),
  height: integer("height").notNull().unique(),
  hash: text("hash").notNull().unique(),
  parentHash: text("parent_hash").notNull(),
  minerAddress: text("miner_address"),
  timestamp: timestamp("timestamp").defaultNow(),
  transactionCount: integer("transaction_count").default(0),
  size: integer("size").default(0),
  nonce: text("nonce").default("0"),
});

// ─── Transactions ──────────────────────────────────────────────────────────
export const transactions = pgTable("transactions", {
  id: serial("id").primaryKey(),
  hash: text("hash").notNull().unique(),
  blockHeight: integer("block_height"),
  fromAddress: text("from_address").notNull(),
  toAddress: text("to_address").notNull(),
  amount: bigint("amount", { mode: "number" }).notNull(),
  fee: bigint("fee", { mode: "number" }).default(0),
  type: text("type").notNull().default("transfer"),
  status: text("status").notNull().default("pending"),
  timestamp: timestamp("timestamp").defaultNow(),
  data: jsonb("data"),
});

// ─── Contracts ─────────────────────────────────────────────────────────────
export const contracts = pgTable("contracts", {
  id: serial("id").primaryKey(),
  address: text("address").notNull().unique(),
  ownerAddress: text("owner_address").notNull(),
  code: text("code").notNull(),
  state: jsonb("state").default({}),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// ─── Chat Conversations ────────────────────────────────────────────────────
export const chat_conversations = pgTable("chat_conversations", {
  id: serial("id").primaryKey(),
  conversationId: text("conversation_id").notNull().unique(),
  participantA: varchar("participant_a").notNull(),
  participantB: varchar("participant_b").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  lastMessageAt: timestamp("last_message_at").defaultNow(),
});

// ─── Chat Messages (Triple-encrypted envelopes) ────────────────────────────
export const chat_messages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  messageId: text("message_id").notNull().unique(),
  conversationId: text("conversation_id").notNull(),
  senderAddress: text("sender_address").notNull(),
  recipientAddress: text("recipient_address").notNull(),
  ciphertextLayer1: text("ciphertext_layer1").notNull(),
  ciphertextLayer2: text("ciphertext_layer2").notNull(),
  ciphertextLayer3: text("ciphertext_layer3").notNull(),
  iv1: text("iv1").notNull(),
  iv2: text("iv2").notNull(),
  iv3: text("iv3").notNull(),
  authTag1: text("auth_tag1").notNull(),
  authTag3: text("auth_tag3").notNull(),
  messageHash: text("message_hash").notNull(),
  tokenCost: bigint("token_cost", { mode: "number" }).notNull().default(0),
  sequenceNumber: integer("sequence_number").notNull().default(0),
  status: text("status").notNull().default("delivered"),
  sentAt: timestamp("sent_at").defaultNow(),
});

// ─── Mining Sessions ───────────────────────────────────────────────────────
export const mining_sessions = pgTable("mining_sessions", {
  id: serial("id").primaryKey(),
  walletAddress: text("wallet_address").notNull(),
  userId: varchar("user_id").notNull(),
  isActive: boolean("is_active").default(false),
  totalHashes: bigint("total_hashes", { mode: "number" }).default(0),
  blocksFound: integer("blocks_found").default(0),
  totalRewards: bigint("total_rewards", { mode: "number" }).default(0),
  difficulty: integer("difficulty").default(4),
  lastActiveAt: timestamp("last_active_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

// ─── Mining Work Units ─────────────────────────────────────────────────────
export const mining_work = pgTable("mining_work", {
  id: serial("id").primaryKey(),
  workId: text("work_id").notNull().unique(),
  blockHeight: integer("block_height").notNull(),
  challenge: text("challenge").notNull(),
  difficulty: integer("difficulty").notNull().default(4),
  reward: bigint("reward", { mode: "number" }).notNull().default(50),
  claimedBy: text("claimed_by"),
  claimedAt: timestamp("claimed_at"),
  createdAt: timestamp("created_at").defaultNow(),
  expiresAt: timestamp("expires_at"),
});

// ─── Relations ─────────────────────────────────────────────────────────────
export const walletRelations = relations(wallets, ({ one }) => ({
  user: one(authUsers, { fields: [wallets.userId], references: [authUsers.id] }),
}));

// ─── Insert Schemas ────────────────────────────────────────────────────────
export const insertWalletSchema = createInsertSchema(wallets).omit({ id: true, createdAt: true, balance: true, nonce: true });
export const insertTransactionSchema = createInsertSchema(transactions).omit({ id: true, hash: true, timestamp: true, blockHeight: true, status: true });

// ─── Types ─────────────────────────────────────────────────────────────────
export type User = typeof authUsers.$inferSelect;
export type Wallet = typeof wallets.$inferSelect;
export type Block = typeof blocks.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Contract = typeof contracts.$inferSelect;
export type ChatConversation = typeof chat_conversations.$inferSelect;
export type ChatMessage = typeof chat_messages.$inferSelect;
export type MiningSession = typeof mining_sessions.$inferSelect;

export type InsertTransaction = z.infer<typeof insertTransactionSchema>;

export type CreateTransactionRequest = {
  toAddress: string;
  amount: number;
  type?: "transfer" | "vote" | "contract" | "mining_reward" | "chat_fee";
  data?: any;
};

export type ChainStats = {
  height: number;
  circulatingSupply: number;
  transactionCount: number;
  lastBlockTime: Date | null;
  tps: number;
};
