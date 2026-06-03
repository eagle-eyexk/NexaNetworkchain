/**
 * On-chain Incident Response Graph Platform
 * Tracks security incidents with full attack timeline,
 * fund flow tracing, affected address graphs, and response coordination.
 */

import { db } from "../db";
import { security_incidents } from "@shared/schema";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";

export type AttackType =
  | "flash_loan"
  | "reentrancy"
  | "price_oracle"
  | "access_control"
  | "logic_error"
  | "front_running"
  | "governance"
  | "bridge_exploit"
  | "rug_pull"
  | "key_compromise";

export type IncidentStatus = "investigating" | "contained" | "resolved" | "ongoing";

export interface IncidentTimeline {
  timestamp: string;
  event: string;
  actor?: string;
  txHash?: string;
}

export interface AttackVector {
  entryPoint: string;
  exploitedFunction?: string;
  steps: string[];
  fundsPath: string[];
  mixerUsed: boolean;
  bridgeCrossings: number;
}

export interface SecurityIncident {
  id: number;
  incidentId: string;
  title: string;
  attackType: AttackType;
  status: IncidentStatus;
  severity: string;
  totalLoss: number;
  affectedProtocols: string[];
  attackVector: AttackVector;
  timeline: IncidentTimeline[];
  fundsRecovered: number;
  createdAt: Date;
  resolvedAt: Date | null;
}

// ─── Incident Template Library ─────────────────────────────────────────────

const INCIDENT_TEMPLATES: Array<{
  titleFn: () => string;
  attackType: AttackType;
  severity: string;
  generateLoss: () => number;
  generateTimeline: (id: string) => IncidentTimeline[];
  generateVector: () => AttackVector;
  generateProtocols: () => string[];
}> = [
  {
    titleFn: () => `Flash Loan Price Oracle Manipulation — ${["LendingHub", "SecureSwap", "VaultProtocol", "LiquidFi"][Math.floor(Math.random() * 4)]}`,
    attackType: "flash_loan",
    severity: "critical",
    generateLoss: () => Math.floor(Math.random() * 10000000 + 500000),
    generateProtocols: () => ["LendingHub", "SecureSwap"],
    generateVector: () => ({
      entryPoint: "0x" + crypto.randomBytes(20).toString("hex"),
      exploitedFunction: "borrow(address,uint256)",
      steps: [
        "Flash borrow 50M USDC from liquidity pool",
        "Dump borrowed amount into thin TWAP pool to manipulate price",
        "Borrow protocol tokens at manipulated collateral valuation",
        "Repay flash loan, pocket profit",
      ],
      fundsPath: [
        "0x" + crypto.randomBytes(20).toString("hex"),
        "0xTornadoCash_Relayer",
        "0x" + crypto.randomBytes(20).toString("hex"),
      ],
      mixerUsed: true,
      bridgeCrossings: 1,
    }),
    generateTimeline: (id) => {
      const base = Date.now() - Math.random() * 86400000 * 7;
      return [
        { timestamp: new Date(base).toISOString(), event: "Attacker deployed exploit contract", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 120000).toISOString(), event: "Flash loan initiated — 50M USDC borrowed", actor: "Attacker", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 125000).toISOString(), event: "Oracle price manipulated by 340%", actor: "Exploit", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 130000).toISOString(), event: "Under-collateralized borrow executed", actor: "Exploit", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 135000).toISOString(), event: "Flash loan repaid — attack complete", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 3600000).toISOString(), event: "Incident detected by monitoring system" },
        { timestamp: new Date(base + 7200000).toISOString(), event: "Protocol paused by emergency multisig" },
        { timestamp: new Date(base + 14400000).toISOString(), event: "Funds traced to mixer. Investigation ongoing." },
      ];
    },
  },
  {
    titleFn: () => `Reentrancy Drain — ${["VaultX", "EtherFarm", "SecDeFi", "NanoLend"][Math.floor(Math.random() * 4)]}`,
    attackType: "reentrancy",
    severity: "critical",
    generateLoss: () => Math.floor(Math.random() * 5000000 + 200000),
    generateProtocols: () => ["VaultX"],
    generateVector: () => ({
      entryPoint: "0x" + crypto.randomBytes(20).toString("hex"),
      exploitedFunction: "withdraw(uint256)",
      steps: [
        "Deploy malicious contract with fallback() reentrancy hook",
        "Deposit tokens into vulnerable vault",
        "Call withdraw() — triggers fallback before state update",
        "Re-enter withdraw() 12 times before balance decrements",
        "Extract total vault balance",
      ],
      fundsPath: [
        "0x" + crypto.randomBytes(20).toString("hex"),
        "0x" + crypto.randomBytes(20).toString("hex"),
      ],
      mixerUsed: false,
      bridgeCrossings: 0,
    }),
    generateTimeline: (id) => {
      const base = Date.now() - Math.random() * 86400000 * 14;
      return [
        { timestamp: new Date(base).toISOString(), event: "Exploit contract deployed and funded", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 60000).toISOString(), event: "Initial deposit to vault", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 120000).toISOString(), event: "Reentrancy attack initiated — 12 recursive calls", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 122000).toISOString(), event: "Vault balance drained to zero", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 3600000).toISOString(), event: "White-hat researcher alerts team" },
        { timestamp: new Date(base + 5400000).toISOString(), event: "Postmortem initiated — CEI violation confirmed" },
      ];
    },
  },
  {
    titleFn: () => `Bridge Exploit — Cross-chain Message Forgery`,
    attackType: "bridge_exploit",
    severity: "critical",
    generateLoss: () => Math.floor(Math.random() * 50000000 + 5000000),
    generateProtocols: () => ["SecureBridge", "TargetChain-USDC"],
    generateVector: () => ({
      entryPoint: "0x" + crypto.randomBytes(20).toString("hex"),
      exploitedFunction: "processMessage(bytes)",
      steps: [
        "Forge cross-chain message with crafted payload",
        "Bypass signature validation due to missing msg.sender check",
        "Mint wrapped tokens on destination chain without lock on source",
        "Swap minted tokens for real assets and bridge back",
      ],
      fundsPath: [
        "Source Chain → Exploit Contract",
        "Destination Chain → Attacker Wallet",
        "CEX deposit → Laundered",
      ],
      mixerUsed: true,
      bridgeCrossings: 3,
    }),
    generateTimeline: (id) => {
      const base = Date.now() - Math.random() * 86400000 * 30;
      return [
        { timestamp: new Date(base).toISOString(), event: "Forged message submitted to bridge", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 300000).toISOString(), event: "Bridge validators passed message (signature check bypassed)" },
        { timestamp: new Date(base + 360000).toISOString(), event: "320M tokens minted on destination chain", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 600000).toISOString(), event: "Tokens sold across multiple DEXs" },
        { timestamp: new Date(base + 7200000).toISOString(), event: "Bridge halted — $500M TVL frozen" },
        { timestamp: new Date(base + 86400000).toISOString(), event: "On-chain analysis identifies attacker address" },
        { timestamp: new Date(base + 172800000).toISOString(), event: "Attacker contacted — offers partial return" },
      ];
    },
  },
  {
    titleFn: () => `Governance Attack — Treasury Drain via Flash Proposal`,
    attackType: "governance",
    severity: "high",
    generateLoss: () => Math.floor(Math.random() * 3000000 + 100000),
    generateProtocols: () => ["GovernanceDAO", "TreasuryVault"],
    generateVector: () => ({
      entryPoint: "0x" + crypto.randomBytes(20).toString("hex"),
      exploitedFunction: "castVote(uint256,uint8)",
      steps: [
        "Flash borrow governance tokens to exceed quorum threshold",
        "Submit malicious proposal to drain treasury",
        "Vote with borrowed tokens in same block",
        "Execute proposal before timelock notice",
        "Return borrowed tokens",
      ],
      fundsPath: ["Treasury → Attacker"],
      mixerUsed: false,
      bridgeCrossings: 0,
    }),
    generateTimeline: (id) => {
      const base = Date.now() - Math.random() * 86400000 * 5;
      return [
        { timestamp: new Date(base).toISOString(), event: "Malicious proposal submitted", txHash: "0x" + crypto.randomBytes(32).toString("hex") },
        { timestamp: new Date(base + 13).toISOString(), event: "Flash loan acquired for quorum manipulation" },
        { timestamp: new Date(base + 14).toISOString(), event: "Quorum reached — proposal passed in single block" },
        { timestamp: new Date(base + 86400000).toISOString(), event: "Timelock expired — treasury drained" },
        { timestamp: new Date(base + 86400300).toISOString(), event: "DAO discovers treasury is empty" },
      ];
    },
  },
];

// ─── Engine ────────────────────────────────────────────────────────────────

export class IncidentResponseGraph {
  private static instance: IncidentResponseGraph;

  public static getInstance(): IncidentResponseGraph {
    if (!IncidentResponseGraph.instance) {
      IncidentResponseGraph.instance = new IncidentResponseGraph();
    }
    return IncidentResponseGraph.instance;
  }

  public async generateIncident(): Promise<SecurityIncident> {
    const template = INCIDENT_TEMPLATES[Math.floor(Math.random() * INCIDENT_TEMPLATES.length)];
    const incidentId = "INC-" + crypto.randomBytes(4).toString("hex").toUpperCase();
    const loss = template.generateLoss();
    const recovered = Math.random() > 0.7 ? Math.floor(loss * Math.random() * 0.4) : 0;
    const timeline = template.generateTimeline(incidentId);
    const statuses: IncidentStatus[] = ["investigating", "contained", "resolved", "ongoing"];
    const status = statuses[Math.floor(Math.random() * statuses.length)];

    const [incident] = await db.insert(security_incidents).values({
      incidentId,
      title: template.titleFn(),
      attackType: template.attackType,
      status,
      severity: template.severity,
      totalLoss: loss,
      affectedProtocols: template.generateProtocols(),
      attackVector: template.generateVector(),
      timeline,
      fundsRecovered: recovered,
      resolvedAt: status === "resolved" ? new Date() : null,
    }).returning();

    return incident as unknown as SecurityIncident;
  }

  public async getIncidents(limit = 10): Promise<SecurityIncident[]> {
    return db.select().from(security_incidents)
      .orderBy(desc(security_incidents.createdAt))
      .limit(limit) as unknown as Promise<SecurityIncident[]>;
  }

  public async getIncidentById(id: string): Promise<SecurityIncident | null> {
    const [incident] = await db.select().from(security_incidents)
      .where(eq(security_incidents.incidentId, id));
    return (incident as unknown as SecurityIncident) || null;
  }
}

export const incidentGraph = IncidentResponseGraph.getInstance();
