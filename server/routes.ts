import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { chain } from "./lib/blockchain";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { setupAuth, registerAuthRoutes } from "./replit_integrations/auth";
import { encryptMessage, decryptMessage, calculateFee } from "./lib/crypto-chat";
import { generateWorkUnit, submitWork, calculateBlockReward } from "./lib/nexa-miner";
import { db } from "./db";
import {
  wallets, transactions, chat_messages, chat_conversations, mining_sessions, mining_work
} from "@shared/schema";
import { eq, desc, and, or, sql } from "drizzle-orm";
import crypto from "crypto";

// ─── WebSocket Hub ─────────────────────────────────────────────────────────
class WSHub {
  private wss: WebSocketServer;
  private rooms = new Map<string, Set<WebSocket>>(); // address → clients

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws, req) => {
      const address = new URL(req.url!, `http://localhost`).searchParams.get('address') || 'anon';
      if (!this.rooms.has(address)) this.rooms.set(address, new Set());
      this.rooms.get(address)!.add(ws);
      ws.on('close', () => this.rooms.get(address)?.delete(ws));
    });
  }

  public broadcast(type: string, data: any) {
    const msg = JSON.stringify({ type, data });
    this.wss.clients.forEach(c => c.readyState === WebSocket.OPEN && c.send(msg));
  }

  public sendToAddress(address: string, type: string, data: any) {
    const clients = this.rooms.get(address);
    if (!clients) return;
    const msg = JSON.stringify({ type, data });
    clients.forEach(c => c.readyState === WebSocket.OPEN && c.send(msg));
  }
}

// ─── Route Registration ────────────────────────────────────────────────────
export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  await setupAuth(app);
  registerAuthRoutes(app);

  const wsHub = new WSHub(httpServer);

  // Chain heartbeat — mine a block every 15s (authority node)
  setInterval(async () => {
    try {
      const newBlock = await chain.mineBlock("0xAUTHORITY_NODE_01");
      const stats = await chain.getChainStats();
      wsHub.broadcast('BLOCK_MINED', newBlock);
      wsHub.broadcast('STATS_UPDATE', stats);
    } catch {}
  }, 15000);

  // ── Chain ─────────────────────────────────────────────────────────────────

  app.get(api.chain.stats.path, async (_req, res) => {
    res.json(await chain.getChainStats());
  });

  app.get(api.chain.blocks.path, async (req, res) => {
    const limit = Number(req.query.limit) || 10;
    res.json(await storage.getBlocks(limit));
  });

  app.get('/api/chain/tx/:hash', async (req, res) => {
    const [tx] = await db.select().from(transactions).where(eq(transactions.hash, req.params.hash));
    if (!tx) return res.sendStatus(404);
    res.json(tx);
  });

  // ── Nodes ─────────────────────────────────────────────────────────────────

  app.get('/api/nodes', (_req, res) => {
    res.json([
      { id: "NODE-01", address: "0xAUTHORITY_NODE_01", status: "active", role: "validator", region: "US-EAST", uptime: 99.98 },
      { id: "NODE-02", address: "0xAUTHORITY_NODE_02", status: "active", role: "relay",     region: "EU-WEST", uptime: 99.91 },
      { id: "NODE-03", address: "0xAUTHORITY_NODE_03", status: "syncing", role: "archive",   region: "AP-EAST", uptime: 98.54 },
    ]);
  });

  // ── Wallet ────────────────────────────────────────────────────────────────

  app.get(api.wallet.me.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.sendStatus(404);
    res.json(wallet);
  });

  app.post(api.wallet.create.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const existing = await storage.getWalletByUserId(userId);
    if (existing) return res.status(409).json({ message: "Wallet already exists" });
    const address = "0x" + crypto.createHmac("sha256", "NEXA_DERIVATION_KEY_v1").update(userId).digest("hex").substring(0, 40);
    const privateKey = crypto.randomBytes(32).toString('hex');
    const wallet = await storage.createWallet(userId, address, privateKey);
    res.status(201).json(wallet);
  });

  app.post("/api/wallet/autoprovision", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    try {
      const existing = await storage.getWalletByUserId(userId);
      if (existing) return res.json({ address: existing.address, isNew: false });
      const address = "0x" + crypto.createHmac("sha256", "NEXA_DERIVATION_KEY_v1").update(userId).digest("hex").substring(0, 40);
      const privateKey = crypto.randomBytes(32).toString('hex');
      // Genesis grant: 1000 NEXA welcome allocation
      const wallet = await storage.createWallet(userId, address, privateKey);
      await db.update(wallets).set({ balance: 1000 }).where(eq(wallets.address, address));
      await db.insert(transactions).values({
        hash: crypto.createHash("sha256").update("genesis:" + address + Date.now()).digest("hex"),
        fromAddress: "0xGENESIS_POOL",
        toAddress: address,
        amount: 1000,
        fee: 0,
        type: "transfer",
        status: "confirmed",
        data: { note: "NEXA Network Welcome Grant" },
      });
      res.json({ address: wallet.address, isNew: true, balance: 1000 });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post(api.wallet.transfer.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const fromWallet = await storage.getWalletByUserId(userId);
    if (!fromWallet) return res.status(400).json({ message: "No wallet found" });
    const input = api.wallet.transfer.input.parse(req.body);
    try {
      const tx = await chain.createTransaction({ fromAddress: fromWallet.address, toAddress: input.toAddress, amount: input.amount, type: "transfer", data: input.data });
      wsHub.broadcast('NEW_TRANSACTION', tx);
      res.status(201).json(tx);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  app.get(api.wallet.transactions.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.json([]);
    res.json(await storage.getTransactionsByAddress(wallet.address));
  });

  // ── Faucet ────────────────────────────────────────────────────────────────

  app.post(api.faucet.drip.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.status(400).json({ message: "Create a wallet first" });
    const amount = 500;
    const tx = await chain.createTransaction({ fromAddress: "0xFAUCET_RESERVE", toAddress: wallet.address, amount, type: "transfer", data: { note: "NEXA Faucet" } });
    wsHub.broadcast('NEW_TRANSACTION', tx);
    res.json(tx);
  });

  // ── Explorer ──────────────────────────────────────────────────────────────

  app.get('/api/explorer/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ type: 'empty' });
    try {
      const [tx] = await db.select().from(transactions).where(eq(transactions.hash, q));
      if (tx) return res.json({ type: 'transaction', data: tx });
    } catch {}
    try {
      const [wallet] = await db.select().from(wallets).where(eq(wallets.address, q));
      if (wallet) return res.json({ type: 'wallet', data: { address: wallet.address, balance: wallet.balance, nonce: wallet.nonce } });
    } catch {}
    res.json({ type: 'not_found' });
  });

  // ── Chat (Triple-Encrypted Messaging) ─────────────────────────────────────

  // Preview fee before sending
  app.post('/api/chat/fee', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const { message } = req.body;
    if (!message || typeof message !== 'string') return res.status(400).json({ message: 'message required' });
    res.json({ fee: calculateFee(message), breakdown: {
      base: 10,
      byteFee: Math.ceil(Buffer.byteLength(message, 'utf8') / 50),
      encryptionFee: 15,
      total: calculateFee(message),
    }});
  });

  // Send encrypted message
  app.post('/api/chat/send', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const { recipientAddress, message } = req.body;

    if (!recipientAddress || !message) return res.status(400).json({ message: 'recipientAddress and message required' });
    if (typeof message !== 'string' || message.length > 2000) return res.status(400).json({ message: 'Message too long (max 2000 chars)' });

    const senderWallet = await storage.getWalletByUserId(userId);
    if (!senderWallet) return res.status(400).json({ message: 'No wallet. Create a wallet first.' });

    // Check recipient exists
    const [recipientWallet] = await db.select().from(wallets).where(eq(wallets.address, recipientAddress));
    if (!recipientWallet) return res.status(404).json({ message: 'Recipient address not found on NEXA Network.' });

    // Calculate fee and check balance
    const fee = calculateFee(message);
    if (senderWallet.balance < fee) {
      return res.status(402).json({
        message: `Insufficient NEXA balance. Required: ${fee} NEXA, Available: ${senderWallet.balance} NEXA.`,
        required: fee,
        available: senderWallet.balance,
      });
    }

    // Triple-encrypt the message
    const envelope = encryptMessage(message, senderWallet.address, recipientAddress);

    // Get or create conversation
    const convId = [senderWallet.address, recipientAddress].sort().join(':');
    const [existing] = await db.select().from(chat_conversations).where(eq(chat_conversations.conversationId, convId));
    if (!existing) {
      await db.insert(chat_conversations).values({
        conversationId: convId,
        participantA: senderWallet.address,
        participantB: recipientAddress,
      });
    } else {
      await db.update(chat_conversations).set({ lastMessageAt: new Date() }).where(eq(chat_conversations.conversationId, convId));
    }

    // Get next sequence number
    const [seqRow] = await db.select({ max: sql<number>`MAX(sequence_number)` })
      .from(chat_messages).where(eq(chat_messages.conversationId, convId));
    const seq = (seqRow?.max || 0) + 1;

    // Persist encrypted message
    const [savedMsg] = await db.insert(chat_messages).values({
      messageId: crypto.randomUUID(),
      conversationId: convId,
      senderAddress: senderWallet.address,
      recipientAddress,
      ciphertextLayer1: envelope.ciphertext_layer1,
      ciphertextLayer2: envelope.ciphertext_layer2,
      ciphertextLayer3: envelope.ciphertext_layer3,
      iv1: envelope.iv1,
      iv2: envelope.iv2,
      iv3: envelope.iv3,
      authTag1: envelope.auth_tag1,
      authTag3: envelope.auth_tag3,
      messageHash: envelope.message_hash,
      tokenCost: fee,
      sequenceNumber: seq,
      status: 'delivered',
    }).returning();

    // Deduct tokens (atomic: deduct fee from sender, fee burned/protocol)
    await db.update(wallets)
      .set({ balance: sql`${wallets.balance} - ${fee}` })
      .where(eq(wallets.address, senderWallet.address));

    // Record fee transaction
    await db.insert(transactions).values({
      hash: envelope.message_hash.substring(0, 64),
      fromAddress: senderWallet.address,
      toAddress: "0xPROTOCOL_BURN",
      amount: fee,
      fee: 0,
      type: "chat_fee",
      status: "confirmed",
      data: { messageId: savedMsg.messageId, layers: 3 },
    });

    // Real-time delivery via WebSocket
    const decrypted = decryptMessage(envelope, senderWallet.address, recipientAddress);
    const payload = {
      messageId: savedMsg.messageId,
      conversationId: convId,
      senderAddress: senderWallet.address,
      plaintext: decrypted,
      tokenCost: fee,
      sentAt: savedMsg.sentAt,
      sequenceNumber: seq,
    };
    wsHub.sendToAddress(recipientAddress, 'NEW_MESSAGE', payload);
    wsHub.sendToAddress(senderWallet.address, 'NEW_MESSAGE', payload);

    res.status(201).json({ messageId: savedMsg.messageId, tokenCost: fee, sequenceNumber: seq });
  });

  // List conversations
  app.get('/api/chat/conversations', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.json([]);
    const convs = await db.select().from(chat_conversations)
      .where(or(eq(chat_conversations.participantA, wallet.address), eq(chat_conversations.participantB, wallet.address)))
      .orderBy(desc(chat_conversations.lastMessageAt));
    res.json(convs.map(c => ({ ...c, myAddress: wallet.address })));
  });

  // Get messages in a conversation (decrypted for the authenticated user)
  app.get('/api/chat/conversations/:convId/messages', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.status(400).json({ message: 'No wallet' });
    const { convId } = req.params;

    // Verify user is part of this conversation
    const [conv] = await db.select().from(chat_conversations).where(eq(chat_conversations.conversationId, convId));
    if (!conv) return res.sendStatus(404);
    if (conv.participantA !== wallet.address && conv.participantB !== wallet.address) return res.sendStatus(403);

    const msgs = await db.select().from(chat_messages)
      .where(eq(chat_messages.conversationId, convId))
      .orderBy(chat_messages.sequenceNumber);

    // Decrypt each message
    const decrypted = msgs.map(m => {
      try {
        const plaintext = decryptMessage({
          ciphertext_layer1: m.ciphertextLayer1,
          ciphertext_layer2: m.ciphertextLayer2,
          ciphertext_layer3: m.ciphertextLayer3,
          iv1: m.iv1, iv2: m.iv2, iv3: m.iv3,
          auth_tag1: m.authTag1, auth_tag3: m.authTag3,
          message_hash: m.messageHash,
          token_cost: m.tokenCost,
        }, m.senderAddress, m.recipientAddress);
        return { messageId: m.messageId, senderAddress: m.senderAddress, plaintext, tokenCost: m.tokenCost, sentAt: m.sentAt, sequenceNumber: m.sequenceNumber };
      } catch { return null; }
    }).filter(Boolean);

    res.json(decrypted);
  });

  // Start a new conversation (by recipient wallet address)
  app.post('/api/chat/conversations', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const myWallet = await storage.getWalletByUserId(userId);
    if (!myWallet) return res.status(400).json({ message: 'No wallet' });
    const { recipientAddress } = req.body;
    if (!recipientAddress) return res.status(400).json({ message: 'recipientAddress required' });
    const [recipWallet] = await db.select().from(wallets).where(eq(wallets.address, recipientAddress));
    if (!recipWallet) return res.status(404).json({ message: 'Recipient address not found' });
    const convId = [myWallet.address, recipientAddress].sort().join(':');
    const [existing] = await db.select().from(chat_conversations).where(eq(chat_conversations.conversationId, convId));
    if (existing) return res.json(existing);
    const [conv] = await db.insert(chat_conversations).values({
      conversationId: convId, participantA: myWallet.address, participantB: recipientAddress,
    }).returning();
    res.status(201).json(conv);
  });

  // ── Mining ─────────────────────────────────────────────────────────────────

  // Get current mining status
  app.get('/api/mining/status', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.status(400).json({ message: 'No wallet' });
    const [session] = await db.select().from(mining_sessions).where(eq(mining_sessions.walletAddress, wallet.address));
    res.json(session || { isActive: false, totalHashes: 0, blocksFound: 0, totalRewards: 0, walletAddress: wallet.address });
  });

  // Toggle mining on/off
  app.post('/api/mining/toggle', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.status(400).json({ message: 'No wallet' });
    const [existing] = await db.select().from(mining_sessions).where(eq(mining_sessions.walletAddress, wallet.address));
    if (existing) {
      const [updated] = await db.update(mining_sessions)
        .set({ isActive: !existing.isActive, lastActiveAt: new Date() })
        .where(eq(mining_sessions.walletAddress, wallet.address))
        .returning();
      return res.json(updated);
    }
    const [created] = await db.insert(mining_sessions).values({
      walletAddress: wallet.address, userId, isActive: true,
    }).returning();
    res.json(created);
  });

  // Request a work unit to solve
  app.post('/api/mining/work', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.status(400).json({ message: 'No wallet' });

    // Check mining is active
    const [session] = await db.select().from(mining_sessions).where(eq(mining_sessions.walletAddress, wallet.address));
    if (!session?.isActive) return res.status(403).json({ message: 'Enable mining first' });

    const workUnit = await generateWorkUnit(wallet.address);

    // Persist work unit
    await db.insert(mining_work).values({
      workId: workUnit.workId,
      blockHeight: workUnit.blockHeight,
      challenge: workUnit.challenge,
      difficulty: workUnit.difficulty,
      reward: workUnit.reward,
      expiresAt: new Date(workUnit.expiresAt * 1000),
    }).onConflictDoNothing();

    res.json(workUnit);
  });

  // Submit proof of work
  app.post('/api/mining/submit', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.status(400).json({ message: 'No wallet' });
    const { workId, nonce, challenge, difficulty, reward, blockHeight, expiresAt } = req.body;
    if (!workId || !nonce) return res.status(400).json({ message: 'workId and nonce required' });

    // Check not already claimed
    const [workRow] = await db.select().from(mining_work).where(eq(mining_work.workId, workId));
    if (workRow?.claimedBy) return res.status(409).json({ message: 'Work unit already claimed' });

    const workUnit = { workId, challenge, difficulty, reward, blockHeight, expiresAt: Math.floor(new Date(expiresAt).getTime() / 1000) };
    const result = await submitWork(workUnit, nonce, wallet.address);

    if (result.valid) {
      // Mark work as claimed
      await db.update(mining_work).set({ claimedBy: wallet.address, claimedAt: new Date() }).where(eq(mining_work.workId, workId));
      // Update mining stats
      await db.update(mining_sessions)
        .set({
          blocksFound: sql`${mining_sessions.blocksFound} + 1`,
          totalRewards: sql`${mining_sessions.totalRewards} + ${result.reward!}`,
          totalHashes: sql`${mining_sessions.totalHashes} + ${req.body.hashCount || 1000}`,
          lastActiveAt: new Date(),
        })
        .where(eq(mining_sessions.walletAddress, wallet.address));
      wsHub.broadcast('MINING_REWARD', { address: wallet.address, reward: result.reward });
    }

    res.json(result);
  });

  // Hash count update (heartbeat from miner)
  app.post('/api/mining/heartbeat', async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.sendStatus(400);
    const { hashCount } = req.body;
    await db.update(mining_sessions)
      .set({ totalHashes: sql`${mining_sessions.totalHashes} + ${hashCount || 0}`, lastActiveAt: new Date() })
      .where(eq(mining_sessions.walletAddress, wallet.address));
    res.json({ ok: true });
  });

  return httpServer;
}
