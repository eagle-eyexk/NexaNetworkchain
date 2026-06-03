import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { TrendingUp, Zap, DollarSign, RefreshCw, BarChart3, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

const STRATEGY_META: Record<string, { color: string; label: string; icon: string }> = {
  arbitrage:    { color: "#00ff88", label: "ARB",    icon: "⚡" },
  frontrun:     { color: "#ff4444", label: "FRONT",  icon: "🎯" },
  backrun:      { color: "#ff8800", label: "BACK",   icon: "🔙" },
  sandwich:     { color: "#ffcc00", label: "SNDWCH", icon: "🥪" },
  jit_liquidity:{ color: "#00aaff", label: "JIT",    icon: "💧" },
  liquidation:  { color: "#aa44ff", label: "LIQ",    icon: "💎" },
  time_bandit:  { color: "#ff44aa", label: "BANDIT", icon: "⏰" },
};

function useMEVOpportunities() {
  return useQuery({
    queryKey: ["/api/mev/opportunities"],
    queryFn: async () => {
      const res = await fetch("/api/mev/opportunities");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 3000,
  });
}

function useMEVStats() {
  return useQuery({
    queryKey: ["/api/mev/stats"],
    queryFn: async () => {
      const res = await fetch("/api/mev/stats");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 3000,
  });
}

function useScanMempool() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: () => apiRequest("POST", "/api/mev/scan"),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/mev/opportunities"] });
      queryClient.invalidateQueries({ queryKey: ["/api/mev/stats"] });
      if (data?.netProfit > 0) {
        toast({
          title: `MEV Found: +${Number(data.netProfit).toLocaleString()} SEC`,
          description: `Strategy: ${data.strategy} — ${data.type}`,
        });
      }
    },
  });
}

export default function MEVAnalyzerPage() {
  const { data: opportunities, isLoading } = useMEVOpportunities();
  const { data: stats } = useMEVStats();
  const { mutate: scanMempool, isPending } = useScanMempool();

  // Build strategy distribution chart data
  const strategyDist = opportunities ? Object.entries(
    opportunities.reduce((acc: Record<string, number>, opp: any) => {
      acc[opp.strategy] = (acc[opp.strategy] || 0) + 1;
      return acc;
    }, {})
  ).map(([strategy, count]) => ({
    strategy: STRATEGY_META[strategy]?.label || strategy,
    count,
    fill: STRATEGY_META[strategy]?.color || "#888",
  })) : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">MEMPOOL_MEV_ANALYZER</h2>
          <p className="text-muted-foreground font-mono text-sm">Real-time Maximum Extractable Value Detection Engine</p>
        </div>
        <Button
          className="bg-primary text-black font-bold hover:bg-primary/90 font-mono"
          onClick={() => scanMempool()}
          disabled={isPending}
          data-testid="button-scan-mempool"
        >
          <Zap className={`w-4 h-4 mr-2 ${isPending ? "animate-pulse" : ""}`} />
          {isPending ? "SCANNING_MEMPOOL..." : "SCAN_MEMPOOL"}
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "OPPORTUNITIES", value: stats?.total ?? "—", sub: "detected", color: "text-primary" },
          { label: "PROFITABLE", value: stats?.profitable ?? "—", sub: "net positive", color: "text-green-400" },
          { label: "SUCCESS_RATE", value: stats?.total ? `${((stats.profitable / stats.total) * 100).toFixed(0)}%` : "—", sub: "of scans", color: "text-secondary" },
          { label: "TOTAL_EXTRACTED", value: stats?.totalExtracted ? `${Number(stats.totalExtracted).toLocaleString()}` : "—", sub: "SEC net profit", color: "text-orange-400" },
        ].map((s) => (
          <div key={s.label} className="glass-panel rounded-xl p-5 border border-white/5">
            <div className="text-xs font-mono text-muted-foreground mb-2">{s.label}</div>
            <div className={`text-2xl md:text-3xl font-mono font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-muted-foreground mt-1">{s.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Strategy Distribution Chart */}
        <div className="glass-panel rounded-xl border border-white/5 p-6">
          <h3 className="font-bold font-mono mb-6 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" />
            STRATEGY_DISTRIBUTION
          </h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={strategyDist} layout="vertical">
                <XAxis type="number" stroke="#555" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="strategy" stroke="#555" fontSize={10} tickLine={false} axisLine={false} width={55} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#000', border: '1px solid #333', fontFamily: 'JetBrains Mono' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Bar dataKey="count" radius={[0, 3, 3, 0]}>
                  {strategyDist.map((entry, index) => (
                    <Cell key={index} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Legend */}
          <div className="mt-4 space-y-1">
            {Object.entries(STRATEGY_META).map(([key, meta]) => (
              <div key={key} className="flex items-center gap-2 text-xs font-mono">
                <div className="w-2 h-2 rounded-full" style={{ background: meta.color }} />
                <span className="text-muted-foreground">{meta.icon} {key.replace(/_/g, " ").toUpperCase()}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Live Opportunity Feed */}
        <div className="xl:col-span-2 glass-panel rounded-xl border border-white/5 flex flex-col">
          <div className="p-5 border-b border-white/5 flex items-center justify-between">
            <h3 className="font-bold font-mono flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-secondary" />
              LIVE_OPPORTUNITY_STREAM
            </h3>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-mono text-muted-foreground">MEMPOOL LIVE</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[480px] divide-y divide-white/5 scrollbar-hide">
            {isLoading ? (
              Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-20 m-4 bg-white/5" />)
            ) : !opportunities?.length ? (
              <div className="text-center text-muted-foreground py-16 font-mono">
                <Zap className="w-10 h-10 mx-auto mb-4 text-primary/30" />
                AWAITING_MEMPOOL_DATA
              </div>
            ) : (
              opportunities.map((opp: any) => {
                const meta = STRATEGY_META[opp.strategy] || { color: "#888", label: "UNK", icon: "?" };
                const profitable = opp.net_profit > 0;
                return (
                  <div key={opp.opp_id} className="p-4 hover:bg-white/3 transition-colors group" data-testid={`mev-opp-${opp.id}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span>{meta.icon}</span>
                        <span className="font-mono font-bold text-sm" style={{ color: meta.color }}>[{meta.label}]</span>
                        <span className="text-sm text-white/80">{opp.type}</span>
                      </div>
                      <Badge className={profitable ? "bg-primary/10 text-primary border-primary/30" : "bg-red-500/10 text-red-400 border-red-500/30"}>
                        {profitable ? "PROFITABLE" : "MARGINAL"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                      <div>
                        <span className="text-muted-foreground">EST_PROFIT</span>
                        <div className="text-green-400 font-bold">{Number(opp.estimated_profit).toLocaleString()} SEC</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">GAS_COST</span>
                        <div className="text-red-400">{Number(opp.gas_cost).toLocaleString()} SEC</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">NET_PROFIT</span>
                        <div className={profitable ? "text-primary font-bold" : "text-muted-foreground"}>
                          {profitable ? "+" : ""}{Number(opp.net_profit).toLocaleString()} SEC
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-between text-[10px] font-mono text-muted-foreground/60 mt-2">
                      <span>BLOCK_WINDOW: {opp.block_window} | PRIO_FEE: {opp.priority_fee} gwei</span>
                      <span>{format(new Date(opp.detected_at), "HH:mm:ss.SSS")}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
