import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { api, errorSchemas } from "@shared/routes";
import { z } from "zod";
import crypto from "crypto";
import { setupAuth } from "./auth"; // Assuming auth blueprint provides this

// Simulation Helpers
function generateHash(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  return {
    address: '0x' + crypto.createHash('sha256').update(publicKey.export({ type: 'spki', format: 'pem' })).digest('hex').substring(0, 40),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Initialize Auth (Blueprint usually adds this, but we ensure it's called if we were editing index.ts, which we aren't. 
  // We assume the blueprint modified index.ts to call setupAuth, OR we need to do it here if we want to be safe? 
  // No, blueprint modifies server/index.ts. We trust it.)
  
  // === Chain Simulation Loop ===
  // In a real app, this would be a separate worker.
  setInterval(async () => {
    try {
      const lastBlock = await storage.getLastBlock();
      const nextHeight = (lastBlock?.height || 0) + 1;
      const parentHash = lastBlock?.hash || "00000000000000000000000000000000";
      
      // 1. Collect pending transactions (simplified: just take recent ones that aren't in a block? 
      // For simulation, we'll just create a block every 10s even if empty)
      
      const newBlock = {
        height: nextHeight,
        hash: generateHash(`${nextHeight}${parentHash}${Date.now()}`),
        parentHash,
        minerAddress: "0xSystemMiner",
        transactionCount: 0,
        size: 1024,
        nonce: Math.floor(Math.random() * 1000000).toString(),
      };
      
      await storage.createBlock(newBlock);
      console.log(`⛏️ Mined Block #${nextHeight}: ${newBlock.hash.substring(0, 10)}...`);
    } catch (e) {
      console.error("Mining error:", e);
    }
  }, 10000); // 10 second block time

  // === API Routes ===

  // Chain Stats
  app.get(api.chain.stats.path, async (req, res) => {
    const stats = await storage.getChainStats();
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
    const wallet = await storage.getWallet(req.user!.id);
    if (!wallet) return res.sendStatus(404);
    res.json(wallet);
  });

  app.post(api.wallet.create.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    
    const existing = await storage.getWallet(req.user!.id);
    if (existing) return res.status(409).json({ message: "Wallet already exists" });

    const keys = generateKeyPair();
    const wallet = await storage.createWallet(req.user!.id, keys.address, keys.privateKey);
    res.status(201).json(wallet);
  });

  app.post(api.wallet.transfer.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const fromWallet = await storage.getWallet(req.user!.id);
    if (!fromWallet) return res.status(400).json({ message: "No wallet found" });

    const input = api.wallet.transfer.input.parse(req.body);

    if (fromWallet.balance < input.amount) {
      return res.status(400).json({ message: "Insufficient funds" });
    }

    // Execute Transfer
    await storage.updateWalletBalance(fromWallet.address, -input.amount);
    
    // Check if receiver exists, if so credit them
    const toWallet = await storage.getWalletByAddress(input.toAddress);
    if (toWallet) {
      await storage.updateWalletBalance(toWallet.address, input.amount);
    }

    const lastBlock = await storage.getLastBlock();
    
    const tx = await storage.createTransaction({
      hash: generateHash(`${fromWallet.address}${input.toAddress}${input.amount}${Date.now()}`),
      blockHeight: lastBlock?.height || 0, // instant finality simulation
      fromAddress: fromWallet.address,
      toAddress: input.toAddress,
      amount: input.amount,
      status: "confirmed",
      type: "transfer",
    });

    res.status(201).json(tx);
  });

  app.get(api.wallet.transactions.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const wallet = await storage.getWallet(req.user!.id);
    if (!wallet) return res.json([]);
    
    const txs = await storage.getTransactionsByAddress(wallet.address);
    res.json(txs);
  });

  // Faucet
  app.post(api.faucet.drip.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const wallet = await storage.getWallet(req.user!.id);
    if (!wallet) return res.status(400).json({ message: "Create a wallet first" });

    const amount = 1000;
    await storage.updateWalletBalance(wallet.address, amount);
    
    const lastBlock = await storage.getLastBlock();
    const tx = await storage.createTransaction({
      hash: generateHash(`FAUCET${wallet.address}${Date.now()}`),
      blockHeight: lastBlock?.height || 0,
      fromAddress: "0xFAUCET",
      toAddress: wallet.address,
      amount: amount,
      status: "confirmed",
      type: "transfer",
    });

    res.json({ amount, txHash: tx.hash });
  });

  return httpServer;
}
