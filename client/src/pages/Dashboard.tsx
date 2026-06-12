import { useChainStats, useBlocks } from "@/hooks/use-chain";
import { useMyWallet } from "@/hooks/use-wallet";
import { Activity, Box, Database, Zap, ArrowRight, Cpu, MessageSquareLock } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

function StatCard({ label, value, sub, icon: Icon, color }: { label: string; value: string; sub?: string; icon: any; color?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-border p-5 card-hover" style={{ boxShadow: "var(--shadow-card)" }}>
      <div className="nexa-bar mb-4 -mx-5 -mt-5 rounded-t-2xl" />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-widest font-mono mb-1">{label}</p>
          <p className="stat-value" style={color ? { color } : {}}>{value}</p>
          {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
        </div>
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "hsl(200 100% 40% / 0.08)" }}>
          <Icon className="w-5 h-5 text-primary" />
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useChainStats();
  const { data: blocks, isLoading: blocksLoading } = useBlocks(8);
  const { data: wallet } = useMyWallet();

  if (statsLoading) return (
    <div className="space-y-8">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
    </div>
  );

  const chartData = blocks?.slice().reverse().map((b, i) => ({ block: `#${b.height}`, txs: b.transactionCount || 0, time: i })) || [];

  return (
    <div className="space-y-8">

      {/* Page header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gradient" style={{ fontFamily: "var(--font-display)" }}>Network Overview</h1>
          <p className="text-muted-foreground text-sm mt-1">
            NEXA Network · <span className="text-emerald-600 font-medium">Mainnet Live</span>
          </p>
        </div>
        {wallet ? (
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl border border-border px-4 py-2 flex items-center gap-3" style={{ boxShadow: "var(--shadow-card)" }}>
              <div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Balance</div>
                <div className="text-lg font-bold text-primary font-mono">{wallet.balance.toLocaleString()} <span className="text-sm text-muted-foreground">NEXA</span></div>
              </div>
              <div className="h-8 w-px bg-border" />
              <Link href="/wallet"><Button size="sm" variant="outline" className="border-primary/30 text-primary hover:bg-primary/5">Wallet →</Button></Link>
            </div>
          </div>
        ) : (
          <Link href="/wallet">
            <Button className="bg-primary hover:bg-primary/90 text-white shadow-sm" style={{ boxShadow: "var(--shadow-cyan)" }}>
              Create Wallet
            </Button>
          </Link>
        )}
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Block Height" value={`#${stats?.height.toLocaleString() || 0}`} icon={Box} sub="Latest confirmed block" />
        <StatCard label="Transactions" value={(stats?.transactionCount || 0).toLocaleString()} icon={Activity} sub="All-time on chain" color="hsl(210 80% 50%)" />
        <StatCard label="NEXA Supply" value={(stats?.circulatingSupply || 0).toLocaleString()} icon={Database} sub="Circulating tokens" color="hsl(155 70% 38%)" />
        <StatCard label="Network TPS" value={(stats?.tps || 0).toFixed(3)} icon={Zap} sub="Transactions per second" color="hsl(35 90% 50%)" />
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { href: "/wallet", icon: Cpu, title: "Mine NEXA", desc: "Activate your device to mine blocks and earn NEXA rewards.", cta: "Start Mining", color: "hsl(200 100% 40%)" },
          { href: "/chat", icon: MessageSquareLock, title: "SecureChat", desc: "Triple-encrypted messaging. Every message costs NEXA and is AES-256 × 3.", cta: "Open Chat", color: "hsl(210 80% 52%)" },
          { href: "/explorer", icon: Activity, title: "Block Explorer", desc: "Browse live transactions, wallet balances, and block history.", cta: "Explore", color: "hsl(155 70% 40%)" },
        ].map(item => (
          <Link key={item.href} href={item.href}>
            <div className="bg-white rounded-2xl border border-border p-5 card-hover cursor-pointer" style={{ boxShadow: "var(--shadow-card)" }}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${item.color}15` }}>
                  <item.icon className="w-5 h-5" style={{ color: item.color }} />
                </div>
                <h3 className="font-semibold" style={{ fontFamily: "var(--font-display)" }}>{item.title}</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{item.desc}</p>
              <div className="flex items-center gap-1 text-sm font-medium" style={{ color: item.color }}>
                {item.cta} <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Block feed + chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Transaction chart */}
        <div className="bg-white rounded-2xl border border-border p-6" style={{ boxShadow: "var(--shadow-card)" }}>
          <h3 className="font-semibold mb-4" style={{ fontFamily: "var(--font-display)" }}>Transaction Activity</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="nexaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(200,100%,40%)" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="hsl(200,100%,40%)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="block" tick={{ fontSize: 10, fill: "hsl(215 16% 55%)" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "hsl(215 16% 55%)" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: "white", border: "1px solid hsl(210 18% 88%)", borderRadius: 12, fontSize: 12 }} />
              <Area type="monotone" dataKey="txs" stroke="hsl(200,100%,40%)" strokeWidth={2} fill="url(#nexaGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Live block feed */}
        <div className="bg-white rounded-2xl border border-border overflow-hidden" style={{ boxShadow: "var(--shadow-card)" }}>
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <h3 className="font-semibold" style={{ fontFamily: "var(--font-display)" }}>Live Block Feed</h3>
            <div className="flex items-center gap-1.5">
              <span className="status-live" />
              <span className="text-xs text-emerald-600 font-medium">Live</span>
            </div>
          </div>
          <div className="divide-y divide-border/50 max-h-64 overflow-y-auto scrollbar-thin">
            {blocksLoading ? [...Array(5)].map((_, i) => <Skeleton key={i} className="h-14 m-2 rounded-lg" />) :
              blocks?.map(b => (
                <div key={b.id} className="px-5 py-3 flex items-center gap-3 hover:bg-slate-50/80 transition-colors">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: "hsl(200 100% 40% / 0.08)" }}>
                    <Box className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-primary font-mono">#{b.height}</span>
                      <span className="text-xs text-muted-foreground truncate font-mono">{b.hash?.slice(0, 16)}…</span>
                    </div>
                    <div className="text-xs text-muted-foreground">{b.transactionCount || 0} txs · {b.timestamp ? format(new Date(b.timestamp), "HH:mm:ss") : "—"}</div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
