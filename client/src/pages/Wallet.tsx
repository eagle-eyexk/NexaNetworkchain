import { useState, useEffect } from "react";
import { useMyWallet, useCreateWallet, useTransfer, useWalletTransactions, useFaucet } from "@/hooks/use-wallet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2, Copy, ArrowUpRight, ArrowDownLeft, Coins, Wallet, Cpu, Play, Square, Zap, Hash } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

const transferSchema = z.object({
  toAddress: z.string().min(10, "Invalid address"),
  amount: z.coerce.number().min(1, "Amount must be at least 1 NEXA"),
});

// ─── Mining Engine (browser-side PoW) ────────────────────────────────────────
function sha256Hex(data: string): Promise<string> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(data)).then(buf =>
    Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("")
  );
}

async function sha256d(data: string): Promise<string> {
  const first = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return Array.from(new Uint8Array(
    await crypto.subtle.digest("SHA-256", first)
  )).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function findNonce(challenge: string, difficulty: number, signal: AbortSignal): Promise<string | null> {
  const target = "0".repeat(difficulty);
  let nonce = Math.floor(Math.random() * 1e9);
  for (let i = 0; i < 2_000_000; i++) {
    if (signal.aborted) return null;
    const proof = await sha256d(challenge + nonce.toString());
    if (proof.startsWith(target)) return nonce.toString();
    nonce++;
    if (i % 500 === 0) await new Promise(r => setTimeout(r, 0)); // yield
  }
  return null;
}

// ─── Mining Panel ─────────────────────────────────────────────────────────────
function MiningPanel({ walletAddress }: { walletAddress: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [isMining, setIsMining] = useState(false);
  const [hashrate, setHashrate] = useState(0);
  const [status, setStatus] = useState("Idle");
  const [abortCtl, setAbortCtl] = useState<AbortController | null>(null);

  const { data: miningStatus } = useQuery<any>({
    queryKey: ["/api/mining/status"],
    refetchInterval: 5000,
  });

  const toggleMining = useMutation({
    mutationFn: () => apiRequest("POST", "/api/mining/toggle", {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/mining/status"] }),
  });

  // Mining loop
  useEffect(() => {
    if (!miningStatus?.isActive) { setIsMining(false); abortCtl?.abort(); return; }
    if (isMining) return;

    setIsMining(true);
    const run = async () => {
      while (true) {
        const abortController = new AbortController();
        setAbortCtl(abortController);
        try {
          setStatus("Fetching work unit…");
          const workRes = await fetch("/api/mining/work", { method: "POST", credentials: "include" });
          if (!workRes.ok) { setStatus("Mining paused — enable first"); await new Promise(r => setTimeout(r, 5000)); continue; }
          const work = await workRes.json();

          setStatus(`Solving PoW (difficulty: ${work.difficulty} zeros)…`);
          const start = Date.now();
          const nonce = await findNonce(work.challenge, work.difficulty, abortController.signal);
          if (nonce === null) { setStatus("Work expired, requesting new…"); continue; }

          const elapsed = (Date.now() - start) / 1000;
          setHashrate(Math.round(2_000_000 / elapsed));
          setStatus("Submitting proof…");

          const submitRes = await fetch("/api/mining/submit", {
            method: "POST", credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...work, nonce, hashCount: Math.round(2_000_000 / elapsed * elapsed) }),
          });
          const result = await submitRes.json();
          if (result.valid) {
            toast({ title: `⛏️ Block Found!`, description: `Reward: ${result.reward} NEXA credited to your wallet.` });
            qc.invalidateQueries({ queryKey: ["/api/wallet/me"] });
            qc.invalidateQueries({ queryKey: ["/api/mining/status"] });
          }
          setStatus("Mining…");
        } catch {
          setStatus("Network error, retrying…");
          await new Promise(r => setTimeout(r, 3000));
        }
      }
    };
    run();
    return () => { abortCtl?.abort(); };
  }, [miningStatus?.isActive]);

  const active = miningStatus?.isActive;

  return (
    <div className={`rounded-2xl border p-5 space-y-4 ${active ? "border-primary/30 card-neon" : "border-border bg-white"}`}
      style={{ boxShadow: active ? "var(--shadow-cyan)" : "var(--shadow-card)" }}>
      <div className="nexa-bar -mx-5 -mt-5 rounded-t-2xl" />

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className={`w-5 h-5 ${active ? "text-primary" : "text-muted-foreground"}`} />
          <h3 className="font-semibold" style={{ fontFamily: "var(--font-display)" }}>Device Mining</h3>
          {active && <span className="text-xs font-mono px-2 py-0.5 rounded-full mining-active text-white">ACTIVE</span>}
        </div>
        <Button
          onClick={() => toggleMining.mutate()}
          disabled={toggleMining.isPending}
          size="sm"
          className={active ? "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100" : "bg-primary text-white hover:bg-primary/90"}
          data-testid="button-mining-toggle"
        >
          {toggleMining.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> :
            active ? <><Square className="w-4 h-4 mr-1.5" />Stop</> : <><Play className="w-4 h-4 mr-1.5" />Start Mining</>}
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { label: "Hashrate", value: active ? `${(hashrate / 1000).toFixed(1)}k/s` : "—", icon: Hash },
          { label: "Blocks Found", value: miningStatus?.blocksFound ?? 0, icon: Zap },
          { label: "Total Earned", value: `${miningStatus?.totalRewards ?? 0} NEXA`, icon: Coins },
        ].map(stat => (
          <div key={stat.label} className="rounded-xl p-3" style={{ background: "hsl(210 15% 97%)" }}>
            <stat.icon className="w-4 h-4 text-primary mx-auto mb-1" />
            <div className="text-xs text-muted-foreground">{stat.label}</div>
            <div className="font-semibold font-mono text-sm">{stat.value}</div>
          </div>
        ))}
      </div>

      {active && (
        <div className="rounded-xl px-4 py-2.5 text-xs font-mono" style={{ background: "hsla(200,100%,40%,0.05)", border: "1px solid hsla(200,100%,40%,0.12)" }}>
          <span className="text-muted-foreground">Status: </span>
          <span className="text-primary">{status}</span>
        </div>
      )}

      <p className="text-xs text-muted-foreground leading-relaxed">
        Your browser solves SHA-256d Proof-of-Work puzzles (difficulty: {miningStatus?.difficulty ?? 3} leading zeros).
        Valid solutions earn NEXA rewards via the halving schedule: <strong>50,000 → 25,000 → 12,500…</strong> every 10,000 blocks.
      </p>
    </div>
  );
}

// ─── Main Wallet Page ──────────────────────────────────────────────────────────
export default function WalletPage() {
  const { data: wallet, isLoading } = useMyWallet();
  const { mutate: createWallet, isPending: isCreating } = useCreateWallet();
  const { mutate: faucet, isPending: isDripping } = useFaucet();
  const { toast } = useToast();
  const { data: transactions } = useWalletTransactions();

  const form = useForm<z.infer<typeof transferSchema>>({
    resolver: zodResolver(transferSchema),
    defaultValues: { toAddress: "", amount: 0 },
  });
  const transfer = useTransfer();

  const onSubmit = (values: z.infer<typeof transferSchema>) => {
    transfer.mutate(values, {
      onSuccess: () => { toast({ title: "Transfer sent!" }); form.reset(); },
      onError: (e: any) => toast({ title: "Transfer failed", description: e.message, variant: "destructive" }),
    });
  };

  if (isLoading) return <div className="p-10 flex justify-center"><Loader2 className="animate-spin w-10 h-10 text-primary" /></div>;

  if (!wallet) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center space-y-6">
        <div className="w-24 h-24 bg-primary/8 rounded-full flex items-center justify-center border border-primary/15">
          <Wallet className="w-12 h-12 text-primary" />
        </div>
        <h2 className="text-3xl font-bold" style={{ fontFamily: "var(--font-display)" }}>Create Your NEXA Wallet</h2>
        <p className="max-w-md text-muted-foreground">Your cryptographic identity on the NEXA Network. Includes a 1,000 NEXA welcome grant.</p>
        <Button size="lg" onClick={() => createWallet()} disabled={isCreating}
          className="bg-primary text-white font-bold hover:bg-primary/90 shadow-md px-8" style={{ boxShadow: "var(--shadow-cyan)" }}>
          {isCreating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Create Wallet
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gradient" style={{ fontFamily: "var(--font-display)" }}>My Wallet</h1>
        <p className="text-muted-foreground text-sm mt-1">NEXA Network · {wallet.address.slice(0, 16)}…</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-5 lg:col-span-2">

          {/* Wallet card */}
          <div className="rounded-2xl p-6 text-white relative overflow-hidden"
            style={{ background: "linear-gradient(135deg, hsl(200 100% 35%), hsl(210 80% 48%), hsl(200 100% 40%))", boxShadow: "0 8px 32px hsla(200,100%,40%,0.3)" }}>
            <div className="absolute top-0 right-0 opacity-10 p-4"><Coins className="w-32 h-32" /></div>
            <div className="relative z-10 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-white/70 text-xs font-mono uppercase tracking-widest">NEXA Balance</span>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.15)" }}>Mainnet</span>
              </div>
              <div className="text-4xl font-bold" style={{ fontFamily: "var(--font-display)" }}>
                {wallet.balance.toLocaleString()} <span className="text-2xl text-white/70">NEXA</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-white/60 text-xs font-mono break-all">{wallet.address}</span>
                <button onClick={() => { navigator.clipboard.writeText(wallet.address); toast({ title: "Address copied!" }); }}
                  className="text-white/60 hover:text-white transition-colors shrink-0" data-testid="button-copy-address">
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex gap-3 pt-1">
                <Button onClick={() => faucet()} disabled={isDripping} size="sm" variant="outline"
                  className="border-white/30 text-white hover:bg-white/15 hover:text-white" data-testid="button-faucet">
                  {isDripping ? <Loader2 className="mr-1.5 h-3 w-3 animate-spin" /> : <Coins className="mr-1.5 h-3 w-3" />}
                  Get 500 NEXA
                </Button>
              </div>
            </div>
          </div>

          {/* Transfer form */}
          <div className="bg-white rounded-2xl border border-border p-5" style={{ boxShadow: "var(--shadow-card)" }}>
            <div className="nexa-bar -mx-5 -mt-5 rounded-t-2xl mb-5" />
            <h3 className="font-semibold mb-4" style={{ fontFamily: "var(--font-display)" }}>Send NEXA</h3>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="toAddress" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs text-muted-foreground uppercase tracking-wider">Recipient Address</FormLabel>
                    <FormControl><Input placeholder="0x…" {...field} className="font-mono cyber-input" data-testid="input-to-address" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="amount" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs text-muted-foreground uppercase tracking-wider">Amount (NEXA)</FormLabel>
                    <FormControl><Input type="number" placeholder="0" {...field} className="font-mono cyber-input" data-testid="input-amount" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <Button type="submit" disabled={transfer.isPending} className="w-full bg-primary text-white hover:bg-primary/90"
                  style={{ boxShadow: "var(--shadow-cyan)" }} data-testid="button-send-transfer">
                  {transfer.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowUpRight className="mr-2 h-4 w-4" />}
                  Send
                </Button>
              </form>
            </Form>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <MiningPanel walletAddress={wallet.address} />

          {/* Transaction history */}
          <div className="bg-white rounded-2xl border border-border overflow-hidden" style={{ boxShadow: "var(--shadow-card)" }}>
            <div className="px-4 py-3 border-b border-border">
              <h3 className="font-semibold text-sm" style={{ fontFamily: "var(--font-display)" }}>Recent Transactions</h3>
            </div>
            <div className="divide-y divide-border/50 max-h-72 overflow-y-auto scrollbar-thin">
              {!transactions?.length ? (
                <div className="p-6 text-center text-muted-foreground text-sm">No transactions yet.</div>
              ) : transactions.map((tx: any) => {
                const isIn = tx.toAddress === wallet.address;
                return (
                  <div key={tx.hash} className="px-4 py-3 flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isIn ? "bg-emerald-50" : "bg-red-50"}`}>
                      {isIn ? <ArrowDownLeft className="w-4 h-4 text-emerald-600" /> : <ArrowUpRight className="w-4 h-4 text-red-500" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-mono text-muted-foreground truncate">{isIn ? tx.fromAddress : tx.toAddress}</div>
                      <div className="text-[10px] text-muted-foreground">{tx.timestamp ? format(new Date(tx.timestamp), "MMM d, HH:mm") : "—"}</div>
                    </div>
                    <div className={`font-semibold text-sm font-mono ${isIn ? "text-emerald-600" : "text-red-500"}`}>
                      {isIn ? "+" : "-"}{tx.amount?.toLocaleString()} NEXA
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
