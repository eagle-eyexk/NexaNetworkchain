import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity, Zap, RefreshCw, Filter, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { useEffect, useRef, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";

const CATEGORY_COLORS: Record<string, string> = {
  transfer:          "#00ff88",
  contract_call:     "#0088ff",
  governance:        "#ffcc00",
  security:          "#ff3333",
  liquidity:         "#00ccff",
  bridge:            "#aa44ff",
  oracle:            "#ff8800",
  system:            "#888888",
  wallet_provisioned:"#00ff88",
};

const PRIORITY_BADGE: Record<string, string> = {
  critical: "bg-red-500/15 text-red-400 border-red-500/30",
  high:     "bg-orange-500/15 text-orange-400 border-orange-500/30",
  normal:   "bg-blue-500/15 text-blue-400 border-blue-500/30",
  low:      "bg-white/10 text-muted-foreground border-white/10",
};

function useEventStream() {
  return useQuery({
    queryKey: ["/api/events/stream"],
    queryFn: async () => {
      const res = await fetch("/api/events/stream");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 2000,
  });
}

function useEventStats() {
  return useQuery({
    queryKey: ["/api/events/stats"],
    queryFn: async () => {
      const res = await fetch("/api/events/stats");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 2000,
  });
}

function useIngestEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest("POST", "/api/events/ingest"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events/stream"] });
      queryClient.invalidateQueries({ queryKey: ["/api/events/stats"] });
    },
  });
}

export default function EventStreamPage() {
  const { data: events, isLoading } = useEventStream();
  const { data: stats } = useEventStats();
  const { mutate: ingestEvent } = useIngestEvent();
  const [filter, setFilter] = useState<string>("all");
  const [autoIngest, setAutoIngest] = useState(true);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-ingest events when enabled
  useEffect(() => {
    if (autoIngest) {
      intervalRef.current = setInterval(() => ingestEvent(), 1500);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [autoIngest]);

  const categories = ["all", "transfer", "security", "liquidity", "bridge", "governance", "oracle", "contract_call", "system"];
  const filtered = filter === "all" ? events : events?.filter((e: any) => e.category === filter);

  // Throughput chart: last 15 events grouped by minute
  const throughputData = (() => {
    if (!events?.length) return [];
    const byMinute: Record<string, number> = {};
    events.slice(0, 30).forEach((e: any) => {
      const key = format(new Date(e.created_at), "HH:mm");
      byMinute[key] = (byMinute[key] || 0) + 1;
    });
    return Object.entries(byMinute).map(([time, count]) => ({ time, count })).reverse().slice(0, 10);
  })();

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">EVENT_STREAM_PROCESSOR</h2>
          <p className="text-muted-foreground font-mono text-sm">High-Frequency Blockchain Event Ingestion Pipeline</p>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-all font-mono text-xs ${
              autoIngest ? "border-primary/40 bg-primary/10 text-primary" : "border-white/10 text-muted-foreground hover:border-white/20"
            }`}
            onClick={() => setAutoIngest(!autoIngest)}
            data-testid="toggle-auto-ingest"
          >
            <Radio className={`w-3 h-3 ${autoIngest ? "animate-pulse" : ""}`} />
            {autoIngest ? "AUTO:ON" : "AUTO:OFF"}
          </div>
          <Button
            variant="outline"
            className="border-white/10 hover:bg-white/5 font-mono text-xs"
            onClick={() => ingestEvent()}
            data-testid="button-ingest-event"
          >
            <Zap className="w-4 h-4 mr-2" />
            INGEST_EVENT
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "TOTAL_EVENTS", value: stats?.total ?? "—", color: "text-primary" },
          { label: "CRITICAL", value: stats?.critical ?? "—", color: "text-red-400" },
          { label: "UNPROCESSED", value: stats?.unprocessed ?? "—", color: "text-orange-400" },
          { label: "VALUE_FLOW", value: stats?.totalValue ? `${(Number(stats.totalValue) / 1000).toFixed(0)}K` : "—", color: "text-secondary" },
        ].map((s) => (
          <div key={s.label} className="glass-panel rounded-xl p-5 border border-white/5">
            <div className="text-xs font-mono text-muted-foreground mb-2">{s.label}</div>
            <div className={`text-2xl md:text-3xl font-mono font-bold ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Throughput chart */}
      <div className="glass-panel rounded-xl p-6 border border-white/5">
        <h3 className="font-mono font-bold mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" />
          INGESTION_THROUGHPUT
        </h3>
        <div className="h-32">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={throughputData}>
              <defs>
                <linearGradient id="eventGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="time" stroke="#555" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke="#555" fontSize={10} tickLine={false} axisLine={false} width={20} />
              <Tooltip contentStyle={{ backgroundColor: '#000', border: '1px solid #333', fontSize: '10px', fontFamily: 'JetBrains Mono' }} />
              <Area type="monotone" dataKey="count" stroke="hsl(var(--primary))" strokeWidth={2} fillOpacity={1} fill="url(#eventGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex gap-2 flex-wrap">
        <Filter className="w-4 h-4 text-muted-foreground self-center" />
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`text-xs font-mono px-3 py-1 rounded border transition-all ${
              filter === cat
                ? "bg-primary/10 border-primary/40 text-primary"
                : "border-white/10 text-muted-foreground hover:border-white/20 hover:text-white"
            }`}
            data-testid={`filter-${cat}`}
          >
            {cat === "all" ? "ALL" : cat.replace(/_/g, "_").toUpperCase()}
            {cat !== "all" && CATEGORY_COLORS[cat] && (
              <span className="ml-1.5 w-1.5 h-1.5 rounded-full inline-block align-middle" style={{ background: CATEGORY_COLORS[cat] }} />
            )}
          </button>
        ))}
      </div>

      {/* Event Feed */}
      <div className="glass-panel rounded-xl border border-white/5 flex flex-col">
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <h3 className="font-bold font-mono flex items-center gap-2">
            <Radio className="w-4 h-4 text-primary animate-pulse" />
            LIVE_EVENT_FEED
          </h3>
          <span className="text-xs font-mono text-muted-foreground">{filtered?.length || 0} EVENTS</span>
        </div>
        <div className="overflow-y-auto max-h-[560px] divide-y divide-white/5 scrollbar-hide">
          {isLoading ? (
            Array(8).fill(0).map((_, i) => <Skeleton key={i} className="h-16 m-3 bg-white/5" />)
          ) : !filtered?.length ? (
            <div className="text-center text-muted-foreground py-16 font-mono">
              <Activity className="w-10 h-10 mx-auto mb-4 text-primary/20" />
              NO_EVENTS_IN_PIPELINE
            </div>
          ) : (
            filtered.map((event: any) => (
              <div key={event.event_id} className="p-3 hover:bg-white/3 transition-colors flex items-center gap-4" data-testid={`event-${event.id}`}>
                {/* Category color dot */}
                <div className="shrink-0 w-2 h-2 rounded-full" style={{ background: CATEGORY_COLORS[event.category] || "#888" }} />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-mono font-bold text-xs text-white">{event.event_type}</span>
                    <Badge className={`text-[10px] border ${PRIORITY_BADGE[event.priority] || PRIORITY_BADGE.normal}`}>
                      {event.priority?.toUpperCase()}
                    </Badge>
                    {!event.processed && (
                      <Badge className="text-[10px] bg-orange-500/10 text-orange-400 border-orange-500/30">QUEUED</Badge>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground truncate">
                    {event.source_address?.slice(0, 12)}... → {event.target_address?.slice(0, 12)}...
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {event.value > 0 && (
                    <div className="font-mono text-xs font-bold" style={{ color: CATEGORY_COLORS[event.category] || "#888" }}>
                      {Number(event.value).toLocaleString()} SEC
                    </div>
                  )}
                  <div className="font-mono text-[10px] text-muted-foreground/60">
                    {format(new Date(event.created_at), "HH:mm:ss.SSS")}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
