import { pgTable, text, serial, integer, boolean, timestamp, jsonb, bigint, varchar, numeric } from "drizzle-orm/pg-core";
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

// === SECURITY LAB TABLES ===

export const exploit_alerts = pgTable("exploit_alerts", {
  id: serial("id").primaryKey(),
  alertId: text("alert_id").notNull().unique(),
  type: text("type").notNull(),
  severity: text("severity").notNull().default("medium"),
  title: text("title").notNull(),
  description: text("description").notNull(),
  txHash: text("tx_hash"),
  affectedAddress: text("affected_address"),
  amountAtRisk: bigint("amount_at_risk", { mode: "number" }).default(0),
  confidence: numeric("confidence", { precision: 5, scale: 2 }).default("0"),
  metadata: jsonb("metadata").default({}),
  status: text("status").notNull().default("active"),
  detectedAt: timestamp("detected_at").defaultNow(),
});

export const mev_opportunities = pgTable("mev_opportunities", {
  id: serial("id").primaryKey(),
  oppId: text("opp_id").notNull().unique(),
  type: text("type").notNull(),
  strategy: text("strategy").notNull(),
  estimatedProfit: bigint("estimated_profit", { mode: "number" }).default(0),
  gasCost: bigint("gas_cost", { mode: "number" }).default(0),
  netProfit: bigint("net_profit", { mode: "number" }).default(0),
  targetTx: text("target_tx"),
  blockWindow: integer("block_window").default(1),
  priorityFee: bigint("priority_fee", { mode: "number" }).default(0),
  status: text("status").notNull().default("pending"),
  metadata: jsonb("metadata").default({}),
  detectedAt: timestamp("detected_at").defaultNow(),
});

export const risk_scores = pgTable("risk_scores", {
  id: serial("id").primaryKey(),
  address: text("address").notNull().unique(),
  addressType: text("address_type").notNull().default("contract"),
  overallScore: numeric("overall_score", { precision: 5, scale: 2 }).default("0"),
  upgradeRisk: numeric("upgrade_risk", { precision: 5, scale: 2 }).default("0"),
  adminKeyRisk: numeric("admin_key_risk", { precision: 5, scale: 2 }).default("0"),
  liquidityRisk: numeric("liquidity_risk", { precision: 5, scale: 2 }).default("0"),
  reentrancyRisk: numeric("reentrancy_risk", { precision: 5, scale: 2 }).default("0"),
  oracleRisk: numeric("oracle_risk", { precision: 5, scale: 2 }).default("0"),
  complexityScore: numeric("complexity_score", { precision: 5, scale: 2 }).default("0"),
  auditStatus: text("audit_status").default("unaudited"),
  tvl: bigint("tvl", { mode: "number" }).default(0),
  flags: jsonb("flags").default([]),
  lastScoredAt: timestamp("last_scored_at").defaultNow(),
});

export const security_incidents = pgTable("security_incidents", {
  id: serial("id").primaryKey(),
  incidentId: text("incident_id").notNull().unique(),
  title: text("title").notNull(),
  attackType: text("attack_type").notNull(),
  status: text("status").notNull().default("investigating"),
  severity: text("severity").notNull().default("high"),
  totalLoss: bigint("total_loss", { mode: "number" }).default(0),
  affectedProtocols: jsonb("affected_protocols").default([]),
  attackVector: jsonb("attack_vector").default({}),
  timeline: jsonb("timeline").default([]),
  fundsRecovered: bigint("funds_recovered", { mode: "number" }).default(0),
  createdAt: timestamp("created_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

export const event_stream = pgTable("event_stream", {
  id: serial("id").primaryKey(),
  eventId: text("event_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  sourceAddress: text("source_address"),
  targetAddress: text("target_address"),
  value: bigint("value", { mode: "number" }).default(0),
  priority: text("priority").notNull().default("normal"),
  category: text("category").notNull().default("transfer"),
  blockHeight: integer("block_height"),
  txHash: text("tx_hash"),
  payload: jsonb("payload").default({}),
  processed: boolean("processed").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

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
