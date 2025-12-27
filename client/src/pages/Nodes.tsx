import { Server, Activity, Power, Terminal } from "lucide-react";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function Nodes() {
  const [active, setActive] = useState(true);
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    if (!active) return;
    
    const interval = setInterval(() => {
      const msgs = [
        `[INFO] Validating block #${Math.floor(Math.random() * 100000)}...`,
        `[DEBUG] Peer handshake: 192.168.1.${Math.floor(Math.random() * 255)}`,
        `[WARN] Mempool size increasing: ${Math.floor(Math.random() * 500)} txs`,
        `[INFO] Sync complete. State root verified.`,
        `[INFO] New block propagation received.`,
      ];
      const newMsg = `${new Date().toISOString()} ${msgs[Math.floor(Math.random() * msgs.length)]}`;
      setLogs(prev => [newMsg, ...prev].slice(0, 50));
    }, 2000);
    
    return () => clearInterval(interval);
  }, [active]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-2">NODE_CONTROLLER</h2>
          <p className="text-muted-foreground font-mono">Local Node Simulation Interface</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant={active ? "default" : "destructive"} className={active ? "bg-primary text-black" : ""}>
            {active ? "ONLINE" : "OFFLINE"}
          </Badge>
          <Button 
            size="icon" 
            variant={active ? "destructive" : "default"}
            onClick={() => setActive(!active)}
            className="rounded-full w-12 h-12 shadow-lg hover:scale-105 transition-transform"
          >
            <Power className="w-5 h-5" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Status Panel */}
        <div className="glass-panel p-6 rounded-xl border border-white/5">
          <div className="flex items-center gap-2 mb-6 text-primary">
            <Server className="w-5 h-5" />
            <h3 className="font-bold">SYSTEM_RESOURCES</h3>
          </div>
          
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span>CPU USAGE</span>
                <span>{active ? "24%" : "0%"}</span>
              </div>
              <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                <div className="h-full bg-primary transition-all duration-1000" style={{ width: active ? '24%' : '0%' }} />
              </div>
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span>MEMORY</span>
                <span>{active ? "4.2 GB" : "0 GB"}</span>
              </div>
              <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                <div className="h-full bg-secondary transition-all duration-1000" style={{ width: active ? '45%' : '0%' }} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span>STORAGE</span>
                <span>842 GB</span>
              </div>
              <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: '65%' }} />
              </div>
            </div>
          </div>
        </div>

        {/* Console Logs */}
        <div className="md:col-span-2 glass-panel p-6 rounded-xl border border-white/5 bg-black font-mono text-xs flex flex-col h-[400px]">
          <div className="flex items-center gap-2 mb-4 text-muted-foreground border-b border-white/10 pb-2">
            <Terminal className="w-4 h-4" />
            <span>syslogd output</span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1 text-green-500/80 font-mono scrollbar-hide">
            {logs.map((log, i) => (
              <div key={i} className="break-all hover:bg-white/5 px-1 rounded">{log}</div>
            ))}
            {!active && <div className="text-red-500">[SYSTEM HALTED]</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
