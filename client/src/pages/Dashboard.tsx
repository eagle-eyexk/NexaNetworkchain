import { useChainStats, useBlocks } from "@/hooks/use-chain";
import { useMyWallet } from "@/hooks/use-wallet";
import { StatCard } from "@/components/StatCard";
import { Activity, Box, Database, Zap } from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useChainStats();
  const { data: blocks, isLoading: blocksLoading } = useBlocks(5);
  const { data: wallet } = useMyWallet();

  // Mock data for chart - in real app, fetch history
  const chartData = [
    { time: '10:00', tps: 12 }, { time: '10:05', tps: 19 },
    { time: '10:10', tps: 15 }, { time: '10:15', tps: 22 },
    { time: '10:20', tps: 28 }, { time: '10:25', tps: 24 },
    { time: '10:30', tps: 35 },
  ];

  if (statsLoading) return <div className="p-10 text-center font-mono animate-pulse">INITIALIZING DASHBOARD_PROTOCOL...</div>;

  return (
    <div className="space-y-8">
      {/* Welcome & Wallet Summary */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">NETWORK_OVERVIEW</h2>
          <p className="text-muted-foreground font-mono text-sm">System Status: <span className="text-primary">OPERATIONAL</span></p>
        </div>
        
        {!wallet ? (
          <Link href="/wallet">
            <Button className="bg-primary hover:bg-primary/90 text-black font-bold">
              INITIALIZE WALLET IDENTITY
            </Button>
          </Link>
        ) : (
          <div className="glass-panel px-4 py-2 rounded-md flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-muted-foreground uppercase">Balance</div>
              <div className="font-mono font-bold text-primary">{wallet.balance.toLocaleString()} SEC</div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <Link href="/wallet">
              <Button size="sm" variant="outline" className="border-primary/50 text-primary hover:bg-primary/10">
                ACCESS WALLET
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          label="Block Height" 
          value={`#${stats?.height.toLocaleString()}`} 
          icon={<Box className="w-5 h-5" />}
          glow
        />
        <StatCard 
          label="TPS (Live)" 
          value={stats?.tps.toFixed(1) || "0.0"} 
          icon={<Zap className="w-5 h-5" />}
          trend="+4.2% from last epoch"
        />
        <StatCard 
          label="Total Transactions" 
          value={stats?.transactionCount.toLocaleString() || "0"} 
          icon={<Database className="w-5 h-5" />}
        />
        <StatCard 
          label="Avg Block Time" 
          value="2.1s" 
          icon={<Activity className="w-5 h-5" />}
        />
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Network Activity Chart */}
        <div className="lg:col-span-2 glass-panel rounded-xl p-6 border border-white/5">
          <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            THROUGHPUT_HISTORY
          </h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorTps" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#555" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#555" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#000', border: '1px solid #333' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Area 
                  type="monotone" 
                  dataKey="tps" 
                  stroke="hsl(var(--primary))" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorTps)" 
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Block Feed */}
        <div className="glass-panel rounded-xl p-6 border border-white/5 flex flex-col h-full">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Box className="w-5 h-5 text-secondary" />
              LATEST_BLOCKS
            </h3>
            <Link href="/explorer" className="text-xs text-primary hover:underline">VIEW ALL</Link>
          </div>
          
          <div className="space-y-4 flex-1 overflow-y-auto pr-2 scrollbar-thin">
            {blocksLoading ? (
              Array(5).fill(0).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full bg-white/5 rounded-md" />
              ))
            ) : (
              blocks?.map((block) => (
                <div key={block.hash} className="bg-black/40 p-3 rounded border border-white/5 hover:border-primary/30 transition-colors group">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-primary font-mono font-bold group-hover:text-glow">#{block.height}</span>
                    <span className="text-xs text-muted-foreground">{format(new Date(block.timestamp!), 'HH:mm:ss')}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-muted-foreground truncate max-w-[120px]">{block.minerAddress?.slice(0, 10)}...</span>
                    <span className="bg-white/5 px-2 py-0.5 rounded text-secondary">{block.transactionCount} txs</span>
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
