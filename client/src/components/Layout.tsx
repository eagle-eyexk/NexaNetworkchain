import { Link, useLocation } from "wouter";
import { LayoutDashboard, Wallet, Boxes, Server, MessageSquareLock, ChevronDown, LogOut, Cpu } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { useChainStats } from "@/hooks/use-chain";
import { useState } from "react";
import nexaLogo from "@assets/nexa-logo.png";

const NAV_ITEMS = [
  { href: "/",         label: "Dashboard",  icon: LayoutDashboard },
  { href: "/wallet",   label: "Wallet",     icon: Wallet },
  { href: "/chat",     label: "SecureChat", icon: MessageSquareLock, badge: "E2E×3" },
  { href: "/explorer", label: "Explorer",   icon: Boxes },
  { href: "/nodes",    label: "Nodes",      icon: Server },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const { data: stats } = useChainStats();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col" style={{ fontFamily: "var(--font-sans)" }}>

      {/* ── Top Bar ─────────────────────────────────────────── */}
      <header className="h-16 border-b border-border bg-white/90 backdrop-blur-xl flex items-center justify-between px-4 md:px-6 sticky top-0 z-50"
        style={{ boxShadow: "0 1px 0 hsl(210 18% 90%), 0 4px 20px hsla(210,30%,15%,0.04)" }}>

        <div className="flex items-center gap-3">
          <img src={nexaLogo} alt="NEXA" className="h-10 w-auto object-contain" style={{ filter: "drop-shadow(0 2px 8px hsla(200,100%,40%,0.2))" }} />
        </div>

        {/* Live metrics strip */}
        <div className="hidden md:flex items-center gap-5 text-xs font-mono">
          <div className="flex flex-col items-center">
            <span className="text-muted-foreground text-[10px] uppercase tracking-widest">Block</span>
            <span className="font-bold text-primary">#{stats?.height.toLocaleString() || "—"}</span>
          </div>
          <div className="h-5 w-px bg-border" />
          <div className="flex flex-col items-center">
            <span className="text-muted-foreground text-[10px] uppercase tracking-widest">TPS</span>
            <span className="font-bold" style={{ color: "hsl(210 80% 52%)" }}>{(stats?.tps || 0).toFixed(2)}</span>
          </div>
          <div className="h-5 w-px bg-border" />
          <div className="flex flex-col items-center">
            <span className="text-muted-foreground text-[10px] uppercase tracking-widest">Supply</span>
            <span className="font-semibold text-foreground">{(stats?.circulatingSupply || 0).toLocaleString()} <span className="text-muted-foreground">NEXA</span></span>
          </div>
          <div className="h-5 w-px bg-border" />
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200">
            <span className="status-live" />
            <span className="text-[10px] font-mono text-emerald-600 uppercase tracking-wider">Mainnet</span>
          </div>
        </div>

        <button className="md:hidden p-2 text-muted-foreground" onClick={() => setMobileOpen(!mobileOpen)} data-testid="button-mobile-menu">
          <ChevronDown className={`w-5 h-5 transition-transform ${mobileOpen ? "rotate-180" : ""}`} />
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden">

        {/* ── Sidebar ─────────────────────────────────────────── */}
        <aside className={`
          ${mobileOpen ? "flex" : "hidden"} md:flex w-56 flex-col
          border-r border-border bg-white p-3 gap-1
          absolute md:relative top-16 md:top-0 left-0 z-40
          h-[calc(100vh-64px)] md:h-auto overflow-y-auto
        `} style={{ boxShadow: "1px 0 0 hsl(210 18% 92%)" }}>

          {/* Operator info */}
          <div className="mb-4 px-3 py-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Signed in as</div>
            <div className="text-xs font-medium text-foreground truncate">{user?.email || "—"}</div>
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="status-live" style={{ background: "hsl(200 100% 40%)", boxShadow: "0 0 0 3px hsla(200,100%,40%,0.12)" }} />
              <span className="text-[10px] font-mono text-primary">NEXA Network</span>
            </div>
          </div>

          {/* Nav */}
          <nav className="flex-1 space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const isActive = location === item.href;
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}>
                  <div
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-150 group`}
                    style={isActive ? {
                      background: "hsl(200 100% 40% / 0.08)",
                      border: "1px solid hsl(200 100% 40% / 0.2)",
                    } : {
                      border: "1px solid transparent",
                    }}
                    data-testid={`nav-${item.href.replace("/", "") || "dashboard"}`}
                  >
                    <Icon className="w-4 h-4 shrink-0 transition-colors"
                      style={{ color: isActive ? "hsl(200 100% 38%)" : "hsl(215 16% 50%)" }} />
                    <span className="text-sm font-medium flex-1 transition-colors"
                      style={{ color: isActive ? "hsl(200 100% 35%)" : "hsl(218 20% 25%)" }}>
                      {item.label}
                    </span>
                    {(item as any).badge && (
                      <span className="crypto-badge">{(item as any).badge}</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </nav>

          {/* Disconnect */}
          <div className="pt-3 mt-2 border-t border-border">
            <Button variant="ghost" className="w-full justify-start text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/5"
              onClick={() => logout()} data-testid="button-disconnect">
              <LogOut className="w-4 h-4 mr-2" /> Sign Out
            </Button>
          </div>
        </aside>

        {/* ── Main ──────────────────────────────────────────────── */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 scrollbar-hide">
          <div className="max-w-6xl mx-auto animate-in">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
