import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Shield, AlertTriangle, Zap, Activity, RefreshCw, Eye, TrendingUp, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const SEVERITY_COLORS: Record<string, string> = {
  critical: "bg-red-500/10 text-red-400 border-red-500/30",
  high: "bg-orange-500/10 text-orange-400 border-orange-500/30",
  medium: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30",
  low: "bg-blue-500/10 text-blue-400 border-blue-500/30",
};

const TYPE_ICONS: Record<string, string> = {
  flash_loan_attack: "⚡",
  sandwich_attack: "🥪",
  price_manipulation: "📊",
  oracle_manipulation: "🔮",
  reentrancy: "🔄",
  governance_attack: "🗳️",
  rugpull: "💀",
  honeypot: "🍯",
};

function useExploitAlerts() {
  return useQuery({
    queryKey: ["/api/security/exploits"],
    queryFn: async () => {
      const res = await fetch("/api/security/exploits");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 8000,
  });
}

function useExploitStats() {
  return useQuery({
    queryKey: ["/api/security/exploits/stats"],
    queryFn: async () => {
      const res = await fetch("/api/security/exploits/stats");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 8000,
  });
}

function useIncidents() {
  return useQuery({
    queryKey: ["/api/security/incidents"],
    queryFn: async () => {
      const res = await fetch("/api/security/incidents");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 15000,
  });
}

function useScanTrigger() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: () => apiRequest("POST", "/api/security/scan"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/security/exploits"] });
      queryClient.invalidateQueries({ queryKey: ["/api/security/exploits/stats"] });
      toast({ title: "Scan Complete", description: "Detection engine processed latest block window." });
    },
  });
}

function useGenerateIncident() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: () => apiRequest("POST", "/api/security/incidents/generate"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/security/incidents"] });
      toast({ title: "Incident Generated", description: "New security incident added to graph." });
    },
  });
}

export default function Security() {
  const { data: alerts, isLoading: alertsLoading } = useExploitAlerts();
  const { data: stats } = useExploitStats();
  const { data: incidents, isLoading: incidentsLoading } = useIncidents();
  const { mutate: runScan, isPending: isScanning } = useScanTrigger();
  const { mutate: generateIncident, isPending: isGenerating } = useGenerateIncident();

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">SECURITY_OPERATIONS</h2>
          <p className="text-muted-foreground font-mono text-sm">DeFi Exploit Detection Engine — Chainalysis Architecture</p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            className="border-primary/40 text-primary hover:bg-primary/10 font-mono"
            onClick={() => runScan()}
            disabled={isScanning}
            data-testid="button-run-scan"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isScanning ? "animate-spin" : ""}`} />
            {isScanning ? "SCANNING..." : "RUN_SCAN"}
          </Button>
          <Button
            variant="outline"
            className="border-secondary/40 text-secondary hover:bg-secondary/10 font-mono"
            onClick={() => generateIncident()}
            disabled={isGenerating}
            data-testid="button-generate-incident"
          >
            <Shield className="w-4 h-4 mr-2" />
            GEN_INCIDENT
          </Button>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "TOTAL_ALERTS", value: stats?.total ?? "—", icon: AlertTriangle, color: "text-primary" },
          { label: "CRITICAL", value: stats?.critical ?? "—", icon: Zap, color: "text-red-400" },
          { label: "ACTIVE", value: stats?.active ?? "—", icon: Activity, color: "text-orange-400" },
          { label: "INCIDENTS", value: incidents?.length ?? "—", icon: Shield, color: "text-secondary" },
        ].map((s) => (
          <div key={s.label} className="glass-panel rounded-xl p-5 border border-white/5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-muted-foreground">{s.label}</span>
              <s.icon className={`w-4 h-4 ${s.color}`} />
            </div>
            <div className={`text-3xl font-mono font-bold ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Alert Feed */}
        <div className="xl:col-span-2 glass-panel rounded-xl border border-white/5 flex flex-col">
          <div className="p-5 border-b border-white/5 flex items-center justify-between">
            <h3 className="font-bold font-mono flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-400" />
              EXPLOIT_ALERT_FEED
            </h3>
            <span className="text-xs font-mono text-muted-foreground">AUTO-REFRESH 8s</span>
          </div>
          <div className="flex-1 overflow-y-auto max-h-[520px] divide-y divide-white/5 scrollbar-hide">
            {alertsLoading ? (
              Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-24 m-4 bg-white/5" />)
            ) : !alerts?.length ? (
              <div className="text-center text-muted-foreground py-16 font-mono">
                <Shield className="w-10 h-10 mx-auto mb-4 text-primary/30" />
                NO_ALERTS_DETECTED
              </div>
            ) : (
              alerts.map((alert: any) => (
                <div key={alert.alert_id} className="p-4 hover:bg-white/3 transition-colors" data-testid={`alert-card-${alert.id}`}>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-lg">{TYPE_ICONS[alert.type] || "🔍"}</span>
                      <span className="font-mono font-bold text-sm truncate">{alert.title}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge className={`text-xs border ${SEVERITY_COLORS[alert.severity] || SEVERITY_COLORS.medium}`}>
                        {alert.severity?.toUpperCase()}
                      </Badge>
                      <span className="text-xs font-mono text-primary">{Number(alert.confidence).toFixed(0)}%</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-2">{alert.description}</p>
                  <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground/60">
                    <span>AMT_RISK: <span className="text-secondary">{Number(alert.amount_at_risk).toLocaleString()} SEC</span></span>
                    <span>{format(new Date(alert.detected_at), "HH:mm:ss")}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Incident Graph */}
        <div className="glass-panel rounded-xl border border-white/5 flex flex-col">
          <div className="p-5 border-b border-white/5 flex items-center gap-2">
            <Eye className="w-5 h-5 text-secondary" />
            <h3 className="font-bold font-mono">INCIDENT_GRAPH</h3>
          </div>
          <div className="flex-1 overflow-y-auto max-h-[520px] scrollbar-hide p-2 space-y-2">
            {incidentsLoading ? (
              Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-28 bg-white/5 rounded-lg" />)
            ) : !incidents?.length ? (
              <div className="text-center text-muted-foreground py-12 font-mono text-sm">NO_INCIDENTS</div>
            ) : (
              incidents.map((inc: any) => (
                <div key={inc.incident_id} className="bg-black/30 rounded-lg p-4 border border-white/5 hover:border-secondary/20 transition-colors" data-testid={`incident-${inc.id}`}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="font-mono font-bold text-xs leading-tight">{inc.title}</span>
                    <Badge className={`text-[10px] shrink-0 ${inc.status === "resolved" ? "bg-primary/10 text-primary border-primary/30" : inc.status === "ongoing" ? "bg-red-500/10 text-red-400 border-red-500/30" : "bg-orange-500/10 text-orange-400 border-orange-500/30"}`}>
                      {inc.status?.toUpperCase()}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-[10px] font-mono mt-2">
                    <span className="text-muted-foreground">LOSS:</span>
                    <span className="text-red-400 font-bold">{Number(inc.total_loss).toLocaleString()} SEC</span>
                  </div>
                  <div className="flex justify-between text-[10px] font-mono">
                    <span className="text-muted-foreground">RECOVERED:</span>
                    <span className="text-primary">{Number(inc.funds_recovered).toLocaleString()} SEC</span>
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground mt-1">
                    TYPE: <span className="text-white/60">{inc.attack_type?.replace(/_/g, " ").toUpperCase()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
