import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, AlertTriangle, Target, RefreshCw, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer, Tooltip } from "recharts";

function useRiskScores() {
  return useQuery({
    queryKey: ["/api/risk/scores"],
    queryFn: async () => {
      const res = await fetch("/api/risk/scores");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 10000,
  });
}

function useScoreAddress() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (address: string) => apiRequest("POST", "/api/risk/score", { address }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/risk/scores"] });
      toast({ title: "Risk Score Computed", description: "Multi-dimensional analysis complete." });
    },
  });
}

function getRiskColor(score: number) {
  if (score >= 80) return { text: "text-red-400", bg: "bg-red-500", label: "CRITICAL", border: "border-red-500/30" };
  if (score >= 65) return { text: "text-orange-400", bg: "bg-orange-500", label: "HIGH", border: "border-orange-500/30" };
  if (score >= 45) return { text: "text-yellow-400", bg: "bg-yellow-500", label: "MEDIUM", border: "border-yellow-500/30" };
  if (score >= 25) return { text: "text-blue-400", bg: "bg-blue-500", label: "LOW", border: "border-blue-500/30" };
  return { text: "text-primary", bg: "bg-primary", label: "SAFE", border: "border-primary/30" };
}

function RiskRadar({ score }: { score: any }) {
  const data = [
    { dimension: "UPGRADE", value: Number(score.upgrade_risk) },
    { dimension: "ADMIN", value: Number(score.admin_key_risk) },
    { dimension: "LIQUIDITY", value: Number(score.liquidity_risk) },
    { dimension: "REENTRANCY", value: Number(score.reentrancy_risk) },
    { dimension: "ORACLE", value: Number(score.oracle_risk) },
    { dimension: "COMPLEXITY", value: Number(score.complexity_score) },
  ];

  const risk = getRiskColor(Number(score.overall_score));

  return (
    <div className="bg-black/20 rounded-xl p-4 border border-white/5 hover:border-white/10 transition-colors" data-testid={`risk-card-${score.id}`}>
      <div className="flex items-start justify-between mb-3">
        <div className="min-w-0">
          <div className="font-mono text-xs text-muted-foreground truncate">{score.address}</div>
          <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
            TVL: {Number(score.tvl).toLocaleString()} SEC · {score.audit_status?.replace(/_/g, " ").toUpperCase()}
          </div>
        </div>
        <div className={`text-right ml-4 shrink-0`}>
          <div className={`text-2xl font-mono font-bold ${risk.text}`}>{Number(score.overall_score).toFixed(0)}</div>
          <div className={`text-[10px] font-mono px-2 py-0.5 rounded border ${risk.text} ${risk.border} bg-black/30`}>{risk.label}</div>
        </div>
      </div>

      <div className="h-32">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data}>
            <PolarGrid stroke="#333" />
            <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 8, fontFamily: "JetBrains Mono", fill: "#666" }} />
            <Radar name="Risk" dataKey="value" stroke={risk.text.replace("text-", "").includes("primary") ? "#00ff88" : "#ff4444"}
              fill={risk.text.replace("text-", "").includes("primary") ? "#00ff8820" : "#ff444420"}
              strokeWidth={1.5} />
            <Tooltip
              contentStyle={{ backgroundColor: '#000', border: '1px solid #333', fontSize: '10px', fontFamily: 'JetBrains Mono' }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      {/* Dimension bars */}
      <div className="space-y-1.5 mt-2">
        {data.map((d) => {
          const r = getRiskColor(d.value);
          return (
            <div key={d.dimension} className="flex items-center gap-2 text-[10px] font-mono">
              <span className="w-20 text-muted-foreground">{d.dimension}</span>
              <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                <div className={`h-full ${r.bg} transition-all`} style={{ width: `${d.value}%` }} />
              </div>
              <span className={`w-8 text-right ${r.text}`}>{d.value.toFixed(0)}</span>
            </div>
          );
        })}
      </div>

      {/* Flags */}
      {score.flags?.length > 0 && (
        <div className="mt-3 space-y-1">
          {score.flags.slice(0, 2).map((flag: string, i: number) => (
            <div key={i} className="text-[10px] font-mono text-orange-400/70 flex items-start gap-1">
              <span className="shrink-0">⚠</span>
              <span className="leading-tight">{flag}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RiskScorerPage() {
  const { data: scores, isLoading } = useRiskScores();
  const { mutate: scoreAddress, isPending } = useScoreAddress();
  const [addressInput, setAddressInput] = useState("");

  const handleScore = () => {
    scoreAddress(addressInput || "");
    setAddressInput("");
  };

  const avgScore = scores?.length
    ? scores.reduce((s: number, r: any) => s + Number(r.overall_score), 0) / scores.length
    : 0;

  const critical = scores?.filter((r: any) => Number(r.overall_score) >= 80).length || 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">CONTRACT_RISK_SCORER</h2>
          <p className="text-muted-foreground font-mono text-sm">Multi-Dimensional Smart Contract Risk Assessment Engine</p>
        </div>
      </div>

      {/* Score Input */}
      <div className="glass-panel rounded-xl p-6 border border-white/5">
        <h3 className="font-mono font-bold mb-4 flex items-center gap-2">
          <Target className="w-5 h-5 text-primary" />
          ANALYZE_CONTRACT
        </h3>
        <div className="flex gap-3">
          <Input
            placeholder="0x... (leave blank for random contract)"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            className="cyber-input font-mono flex-1"
            data-testid="input-contract-address"
          />
          <Button
            onClick={handleScore}
            disabled={isPending}
            className="bg-primary text-black font-bold hover:bg-primary/90 font-mono shrink-0"
            data-testid="button-score-contract"
          >
            {isPending ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Cpu className="w-4 h-4 mr-2" />}
            {isPending ? "SCORING..." : "SCORE"}
          </Button>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-4 mt-6">
          <div className="text-center">
            <div className="text-2xl font-mono font-bold text-primary">{scores?.length || 0}</div>
            <div className="text-xs font-mono text-muted-foreground">ANALYZED</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-mono font-bold text-orange-400">{avgScore.toFixed(1)}</div>
            <div className="text-xs font-mono text-muted-foreground">AVG_RISK</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-mono font-bold text-red-400">{critical}</div>
            <div className="text-xs font-mono text-muted-foreground">CRITICAL</div>
          </div>
        </div>
      </div>

      {/* Scores Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-64 bg-white/5 rounded-xl" />)}
        </div>
      ) : !scores?.length ? (
        <div className="glass-panel rounded-xl p-16 text-center border border-white/5">
          <ShieldCheck className="w-16 h-16 mx-auto mb-4 text-primary/20" />
          <p className="font-mono text-muted-foreground">SCORE_A_CONTRACT_TO_BEGIN_ANALYSIS</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {scores.map((score: any) => <RiskRadar key={score.id} score={score} />)}
        </div>
      )}
    </div>
  );
}
