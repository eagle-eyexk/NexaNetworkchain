import { Link, useLocation } from "wouter";
import { LayoutDashboard, Wallet, Boxes, Server, Activity, LogOut, Hexagon } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { useChainStats } from "@/hooks/use-chain";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const { data: stats } = useChainStats();

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/wallet", label: "Wallet", icon: Wallet },
    { href: "/explorer", label: "Explorer", icon: Boxes },
    { href: "/nodes", label: "Nodes", icon: Server },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans scanline">
      {/* Top Bar - Status */}
      <header className="h-16 border-b border-white/5 bg-black/40 backdrop-blur-md flex items-center justify-between px-6 sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="text-primary animate-pulse-slow">
            <Hexagon className="w-8 h-8 fill-primary/20" strokeWidth={1.5} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-mono tracking-wider leading-none">SECURE_CHAIN</h1>
            <span className="text-[10px] text-muted-foreground tracking-[0.2em] uppercase">Authority Protocol</span>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-8 text-xs font-mono">
          <div className="flex flex-col items-end">
            <span className="text-muted-foreground">HEIGHT</span>
            <span className="text-primary font-bold text-glow">#{stats?.height.toLocaleString() || "---"}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-muted-foreground">TPS</span>
            <span className="text-secondary font-bold">{(stats?.tps || 0).toFixed(2)}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-muted-foreground">SUPPLY</span>
            <span className="text-white">{(stats?.circulatingSupply || 0).toLocaleString()} SEC</span>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-64 hidden md:flex flex-col border-r border-white/5 bg-card/30 backdrop-blur-sm p-4 gap-2">
          <div className="mb-4 px-2">
             <div className="text-xs text-muted-foreground mb-1">OPERATOR</div>
             <div className="font-mono text-sm truncate">{user?.email || "Guest"}</div>
          </div>

          <nav className="flex-1 space-y-1">
            {navItems.map((item) => {
              const isActive = location === item.href;
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href}>
                  <div className={`
                    flex items-center gap-3 px-4 py-3 rounded-md cursor-pointer transition-all duration-200 group
                    ${isActive 
                      ? "bg-primary/10 text-primary border-r-2 border-primary" 
                      : "text-muted-foreground hover:bg-white/5 hover:text-white"
                    }
                  `}>
                    <Icon className={`w-5 h-5 ${isActive ? "text-glow" : "group-hover:text-white"}`} />
                    <span className="font-medium tracking-wide">{item.label}</span>
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-white/5">
            <Button 
              variant="ghost" 
              className="w-full justify-start text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              onClick={() => logout()}
            >
              <LogOut className="w-4 h-4 mr-2" />
              Disconnect
            </Button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 scrollbar-hide">
          <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
