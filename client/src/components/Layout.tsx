import { Link, useLocation } from "wouter";
import {
  LayoutDashboard, Wallet, Boxes, Server,
  Shield, TrendingUp, Target, Activity,
  LogOut, ChevronDown
} from "lucide-react";
import owlLogo from "@assets/owl-eye-logo.png";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { useChainStats } from "@/hooks/use-chain";
import { useState } from "react";

const NAV_ITEMS = [
  {
    section: "CHAIN",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/wallet", label: "Wallet", icon: Wallet },
      { href: "/explorer", label: "Explorer", icon: Boxes },
      { href: "/nodes", label: "Nodes", icon: Server },
    ]
  },
  {
    section: "SECURITY_LAB",
    items: [
      { href: "/security", label: "Exploit Detection", icon: Shield, badge: "LIVE" },
      { href: "/mev", label: "MEV Analyzer", icon: TrendingUp, badge: "LIVE" },
      { href: "/risk", label: "Risk Scorer", icon: Target },
      { href: "/events", label: "Event Stream", icon: Activity, badge: "LIVE" },
    ]
  }
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const { data: stats } = useChainStats();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans scanline">
      {/* Top Bar */}
      <header className="h-14 border-b border-white/5 bg-black/60 backdrop-blur-md flex items-center justify-between px-4 md:px-6 sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <img
            src={owlLogo}
            alt="Owl Eye"
            className="w-9 h-9 rounded-full object-cover ring-1 ring-primary/30"
          />
          <div>
            <h1 className="text-base font-bold font-mono tracking-widest leading-none">OWL_EYE</h1>
            <span className="text-[9px] text-muted-foreground tracking-[0.2em] uppercase">Precision · Power · Principle</span>
          </div>
        </div>

        {/* Live chain metrics */}
        <div className="hidden md:flex items-center gap-6 text-[11px] font-mono">
          <div className="flex flex-col items-center">
            <span className="text-muted-foreground text-[9px]">HEIGHT</span>
            <span className="text-primary font-bold text-glow">#{stats?.height.toLocaleString() || "—"}</span>
          </div>
          <div className="h-6 w-px bg-white/10" />
          <div className="flex flex-col items-center">
            <span className="text-muted-foreground text-[9px]">TPS</span>
            <span className="text-secondary font-bold">{(stats?.tps || 0).toFixed(2)}</span>
          </div>
          <div className="h-6 w-px bg-white/10" />
          <div className="flex flex-col items-center">
            <span className="text-muted-foreground text-[9px]">SUPPLY</span>
            <span className="text-white">{(stats?.circulatingSupply || 0).toLocaleString()} <span className="text-muted-foreground">SEC</span></span>
          </div>
          <div className="h-6 w-px bg-white/10" />
          {/* Live pulse indicator */}
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span className="text-primary text-[9px]">LIVE</span>
          </div>
        </div>

        {/* Mobile menu toggle */}
        <button
          className="md:hidden p-2 text-muted-foreground hover:text-white"
          onClick={() => setMobileOpen(!mobileOpen)}
          data-testid="button-mobile-menu"
        >
          <ChevronDown className={`w-5 h-5 transition-transform ${mobileOpen ? "rotate-180" : ""}`} />
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className={`
          ${mobileOpen ? "flex" : "hidden"} md:flex
          w-64 flex-col border-r border-white/5 bg-black/30 backdrop-blur-sm p-3 gap-1
          absolute md:relative top-14 md:top-0 left-0 z-40 h-[calc(100vh-56px)] md:h-auto
        `}>
          {/* Operator badge */}
          <div className="mb-3 px-3 py-2 bg-white/3 rounded-lg border border-white/5">
            <div className="text-[9px] text-muted-foreground mb-0.5 uppercase tracking-wider">OPERATOR</div>
            <div className="font-mono text-xs truncate text-white/80">{user?.email || "Anonymous"}</div>
            <div className="flex items-center gap-1 mt-1">
              <div className="w-1.5 h-1.5 rounded-full bg-primary" />
              <span className="text-[9px] font-mono text-primary">AUTHENTICATED</span>
            </div>
          </div>

          {/* Nav sections */}
          <nav className="flex-1 space-y-4 overflow-y-auto scrollbar-hide">
            {NAV_ITEMS.map((section) => (
              <div key={section.section}>
                <div className="px-3 mb-1.5 text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">
                  {section.section}
                </div>
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const isActive = location === item.href;
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                      >
                        <div className={`
                          flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer
                          transition-all duration-150 group relative
                          ${isActive
                            ? "bg-primary/10 text-primary border border-primary/20"
                            : "text-muted-foreground hover:bg-white/5 hover:text-white border border-transparent"
                          }
                        `}
                          data-testid={`nav-${item.href.replace("/", "") || "dashboard"}`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-primary" : "group-hover:text-white/80"}`} />
                          <span className="text-sm font-medium flex-1">{item.label}</span>
                          {(item as any).badge && (
                            <span className="text-[8px] font-mono px-1 py-0.5 rounded bg-primary/20 text-primary">
                              {(item as any).badge}
                            </span>
                          )}
                          {isActive && (
                            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-primary rounded-full" />
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Bottom: disconnect */}
          <div className="pt-3 border-t border-white/5 mt-2">
            <Button
              variant="ghost"
              className="w-full justify-start text-muted-foreground hover:text-destructive hover:bg-destructive/10 text-sm"
              onClick={() => logout()}
              data-testid="button-disconnect"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Disconnect
            </Button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 scrollbar-hide">
          <div className="max-w-7xl mx-auto animate-in fade-in duration-300">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
