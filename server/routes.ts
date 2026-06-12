import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { chain } from "./lib/blockchain";
import { exploitDetector } from "./lib/defi-exploit-detector";
import { mevAnalyzer } from "./lib/mev-analyzer";
import { riskScorer } from "./lib/risk-scorer";
import { incidentGraph } from "./lib/incident-graph";
import { eventProcessor, provisionWallet } from "./lib/event-stream-processor";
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

  // 3. Chain Heartbeat — mine block every 15s
  setInterval(async () => {
    try {
      const newBlock = await chain.mineBlock("0xAUTHORITY_NODE_01");
      const stats = await chain.getChainStats();
      wsHub.broadcast('BLOCK_MINED', newBlock);
      wsHub.broadcast('STATS_UPDATE', { ...stats, height: newBlock.height });
    } catch {}
  }, 15000);

  // 4. Security Lab Heartbeat — scan + ingest events every 10s
  setInterval(async () => {
    try {
      const [alert, mev, event] = await Promise.allSettled([
        exploitDetector.runScan(),
        mevAnalyzer.scanMempool(),
        eventProcessor.ingestEvent(),
      ]);

      if (alert.status === "fulfilled" && alert.value) {
        wsHub.broadcast('EXPLOIT_ALERT', alert.value);
      }
      if (mev.status === "fulfilled" && mev.value) {
        wsHub.broadcast('MEV_OPPORTUNITY', mev.value);
      }
      if (event.status === "fulfilled" && event.value) {
        wsHub.broadcast('STREAM_EVENT', event.value);
      }
    } catch {}
  }, 10000);

  // 5. Seed Genesis Block
  (async () => {
    try {
      const lastBlock = await storage.getLastBlock();
      if (!lastBlock) {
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
        console.log("Genesis Block created.");
      }
    } catch (e) {
      console.error("Genesis block error:", e);
    }
  })();

  // 6. Seed initial incidents if none exist
  (async () => {
    try {
      const existing = await incidentGraph.getIncidents(1);
      if (!existing.length) {
        await Promise.all([
          incidentGraph.generateIncident(),
          incidentGraph.generateIncident(),
          incidentGraph.generateIncident(),
        ]);
        console.log("Seeded 3 initial security incidents.");
      }
    } catch {}
  })();

  // 7. Seed initial risk scores if none exist
  (async () => {
    try {
      const existing = await riskScorer.getRecentScores(1);
      if (!existing.length) {
        await riskScorer.generateSampleScores(6);
        console.log("Seeded 6 initial risk scores.");
      }
    } catch {}
  })();

  // ─────────────────────────────────────────────────────────────────
  // CHAIN API ROUTES
  // ─────────────────────────────────────────────────────────────────

  app.get(api.chain.stats.path, async (req, res) => {
    const stats = await chain.getChainStats();
    res.json(stats);
  });

  app.get(api.chain.blocks.path, async (req, res) => {
    const blocks = await storage.getBlocks(Number(req.query.limit) || 10);
    res.json(blocks);
  });

  app.get(api.chain.block.path, async (req, res) => {
    const block = await storage.getBlockByHash(req.params.hash);
    if (!block) return res.status(404).json({ message: "Block not found" });
    res.json(block);
  });

  // ─────────────────────────────────────────────────────────────────
  // WALLET ROUTES
  // ─────────────────────────────────────────────────────────────────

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

    const address = "0x" + crypto.createHmac("sha256", "SECURE_CHAIN_DERIVATION_KEY_v1")
      .update(userId).digest("hex").substring(0, 40);
    const privateKey = crypto.randomBytes(32).toString('hex');

    const wallet = await storage.createWallet(userId, address, privateKey);
    res.status(201).json(wallet);
  });

  // Auto-provision wallet on login (called by frontend after auth)
  app.post("/api/wallet/autoprovision", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    try {
      const result = await provisionWallet(userId);
      res.json(result);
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
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.json([]);
    const txs = await storage.getTransactionsByAddress(wallet.address);
    res.json(txs);
  });

  // ─────────────────────────────────────────────────────────────────
  // FAUCET
  // ─────────────────────────────────────────────────────────────────

  app.post(api.faucet.drip.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const userId = (req.user as any).claims?.sub;
    const wallet = await storage.getWalletByUserId(userId);
    if (!wallet) return res.status(400).json({ message: "Create a wallet first" });

    const amount = 1000;
    const tx = await chain.createTransaction({
      fromAddress: "0xFAUCET_RESERVE",
      toAddress: wallet.address,
      amount,
      type: "transfer",
      data: { msg: "Welcome to Secure Chain" }
    });

    wsHub.broadcast('NEW_TRANSACTION', tx);
    res.json({ amount, txHash: tx.hash });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECURITY — EXPLOIT DETECTION ENGINE
  // ─────────────────────────────────────────────────────────────────

  app.get("/api/security/exploits", async (req, res) => {
    const limit = Number(req.query.limit) || 20;
    const alerts = await exploitDetector.getAlerts(limit);
    res.json(alerts);
  });

  app.get("/api/security/exploits/stats", async (req, res) => {
    const stats = await exploitDetector.getAlertStats();
    res.json(stats);
  });

  app.post("/api/security/scan", async (req, res) => {
    const alert = await exploitDetector.runScan();
    if (alert) wsHub.broadcast("EXPLOIT_ALERT", alert);
    res.json(alert || { message: "No high-confidence exploit detected in this window." });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECURITY — INCIDENT GRAPH
  // ─────────────────────────────────────────────────────────────────

  app.get("/api/security/incidents", async (req, res) => {
    const limit = Number(req.query.limit) || 10;
    const incidents = await incidentGraph.getIncidents(limit);
    res.json(incidents);
  });

  app.get("/api/security/incidents/:id", async (req, res) => {
    const incident = await incidentGraph.getIncidentById(req.params.id);
    if (!incident) return res.status(404).json({ message: "Incident not found" });
    res.json(incident);
  });

  app.post("/api/security/incidents/generate", async (req, res) => {
    const incident = await incidentGraph.generateIncident();
    wsHub.broadcast("NEW_INCIDENT", incident);
    res.json(incident);
  });

  // ─────────────────────────────────────────────────────────────────
  // MEV ANALYZER
  // ─────────────────────────────────────────────────────────────────

  app.get("/api/mev/opportunities", async (req, res) => {
    const limit = Number(req.query.limit) || 20;
    const opps = await mevAnalyzer.getOpportunities(limit);
    res.json(opps);
  });

  app.get("/api/mev/stats", async (req, res) => {
    const stats = await mevAnalyzer.getMEVStats();
    res.json(stats);
  });

  app.post("/api/mev/scan", async (req, res) => {
    const opp = await mevAnalyzer.scanMempool();
    if (opp) wsHub.broadcast("MEV_OPPORTUNITY", opp);
    res.json(opp || { message: "No profitable MEV opportunity found." });
  });

  // ─────────────────────────────────────────────────────────────────
  // RISK SCORER
  // ─────────────────────────────────────────────────────────────────

  app.get("/api/risk/scores", async (req, res) => {
    const limit = Number(req.query.limit) || 15;
    const scores = await riskScorer.getRecentScores(limit);
    res.json(scores);
  });

  app.post("/api/risk/score", async (req, res) => {
    const { address } = req.body;
    const score = await riskScorer.scoreAddress(address || undefined);
    res.json(score);
  });

  // ─────────────────────────────────────────────────────────────────
  // EVENT STREAM
  // ─────────────────────────────────────────────────────────────────

  app.get("/api/events/stream", async (req, res) => {
    const limit = Number(req.query.limit) || 30;
    const events = await eventProcessor.getEvents(limit);
    res.json(events);
  });

  app.get("/api/events/stats", async (req, res) => {
    const stats = await eventProcessor.getEventStats();
    res.json(stats);
  });

  app.post("/api/events/ingest", async (req, res) => {
    const event = await eventProcessor.ingestEvent();
    if (event) wsHub.broadcast("STREAM_EVENT", event);
    res.json(event || { message: "Event ingested." });
  });

  return httpServer;
}
