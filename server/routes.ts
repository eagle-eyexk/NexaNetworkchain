import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { chain } from "./lib/blockchain";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { setupAuth, registerAuthRoutes } from "./replit_integrations/auth";
import crypto from "crypto";

// === WebSocket Hub ===
class WSHub {
  private wss: WebSocketServer;

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws) => {
      console.log('Client connected to Live Chain Feed');
      ws.on('close', () => console.log('Client disconnected'));
    });
  }

  public broadcast(type: string, data: any) {
    const message = JSON.stringify({ type, data });
    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // 1. Setup Auth
  await setupAuth(app);
  registerAuthRoutes(app);

  // 2. Setup Real-time Feed
  const wsHub = new WSHub(httpServer);

  // 3. Chain Heartbeat
  setInterval(async () => {
    try {
      const stats = await chain.getChainStats();
      const newBlock = await chain.mineBlock("0xAUTHORITY_NODE_01");
      
      wsHub.broadcast('BLOCK_MINED', newBlock);
      wsHub.broadcast('STATS_UPDATE', { 
        ...stats, 
        height: newBlock.height 
      });
      
    } catch (e) {
      // Squelch mining errors for empty periods
    }
  }, 15000);

  // 4. Seed Genesis Block
  (async () => {
    try {
      const lastBlock = await storage.getLastBlock();
      if (!lastBlock) {
        console.log("Creating Genesis Block...");
        await storage.createBlock({
          height: 0,
          hash: "0000000000000000000000000000000000000000000000000000000000000000",
          parentHash: "0000000000000000000000000000000000000000000000000000000000000000",
          minerAddress: "0xGENESIS",
          timestamp: new Date(),
          transactionCount: 0,
          size: 0,
          nonce: "0"
        });
      }
    } catch (e) {
      console.error("Genesis block creation failed:", e);
    }
  })();

  // === API Routes ===

  // Chain Stats
  app.get(api.chain.stats.path, async (req, res) => {
    const stats = await chain.getChainStats();
    res.json(stats);
  });

  // Blocks
  app.get(api.chain.blocks.path, async (req, res) => {
    const blocks = await storage.getBlocks(Number(req.query.limit) || 10);
    res.json(blocks);
  });

  app.get(api.chain.block.path, async (req, res) => {
    const block = await storage.getBlockByHash(req.params.hash);
    if (!block) return res.status(404).json({ message: "Block not found" });
    res.json(block);
  });

  // Wallet
  app.get(api.wallet.me.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).id;
    
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.sendStatus(404);
    res.json(wallet);
  });

  app.post(api.wallet.create.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).id;

    const existing = await storage.getWalletByUserId(userId);
    if (existing) return res.status(409).json({ message: "Wallet already exists" });

    // Generate deterministic address from User ID
    const address = "0x" + crypto.createHash('sha256').update(userId).digest('hex').substring(0, 40);
    const privateKey = crypto.randomBytes(32).toString('hex');

    const wallet = await storage.createWallet(userId, address, privateKey);
    res.status(201).json(wallet);
  });

  app.post(api.wallet.transfer.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).id;
    const fromWallet = await storage.getWalletByUserId(userId);
    
    if (!fromWallet) return res.status(400).json({ message: "No wallet found" });

    const input = api.wallet.transfer.input.parse(req.body);

    try {
      const tx = await chain.createTransaction({
        fromAddress: fromWallet.address,
        toAddress: input.toAddress,
        amount: input.amount,
        type: "transfer",
        data: input.data
      });
      
      wsHub.broadcast('NEW_TRANSACTION', tx);
      res.status(201).json(tx);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  app.get(api.wallet.transactions.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).id;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.json([]);
    
    const txs = await storage.getTransactionsByAddress(wallet.address);
    res.json(txs);
  });

  // Faucet
  app.post(api.faucet.drip.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).id;
    const wallet = await storage.getWalletByUserId(userId);
    
    if (!wallet) return res.status(400).json({ message: "Create a wallet first" });

    const amount = 1000;
    const tx = await chain.createTransaction({
      fromAddress: "0xFAUCET_RESERVE",
      toAddress: wallet.address,
      amount: amount,
      type: "transfer",
      data: { msg: "Welcome to Secure Chain" }
    });

    wsHub.broadcast('NEW_TRANSACTION', tx);
    res.json({ amount, txHash: tx.hash });
  });

  return httpServer;
}
