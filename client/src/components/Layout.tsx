import { Link, useLocation } from "wouter";
import {
  LayoutDashboard, Wallet, Boxes, Server,
  Shield, TrendingUp, Target, Activity,
  LogOut, ChevronDown, Lock, Zap
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { useChainStats } from "@/hooks/use-chain";
import { useState } from "react";
import posteraLogo from "@assets/postera-logo.png";

const NAV_ITEMS = [
  {
    section: "CHAIN",
    color: "cyan",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/wallet", label: "Wallet", icon: Wallet },
      { href: "/explorer", label: "Explorer", icon: Boxes },
      { href: "/nodes", label: "Nodes", icon: Server },
    ]
  },
  {
    section: "SECURITY_LAB",
    color: "violet",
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
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      {/* Top Bar */}
      <header className="h-14 border-b border-white/[0.06] bg-[hsl(222,28%,4%,0.92)] backdrop-blur-xl flex items-center justify-between px-4 md:px-6 sticky top-0 z-50"
        style={{ boxShadow: "0 1px 0 hsla(191,100%,52%,0.08), 0 4px 24px hsla(222,30%,3%,0.7)" }}>

        {/* Brand */}
        <div className="flex items-center gap-3">
          <img
            src={posteraLogo}
            alt="POSTERA"
            className="h-8 w-auto object-contain float-glow"
            style={{ filter: "drop-shadow(0 0 8px hsla(191,100%,52%,0.4))" }}
          />
        </div>

        {/* Live chain metrics */}
        <div className="hidden md:flex items-center gap-5 text-[11px] font-mono">
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-[9px] uppercase tracking-widest" style={{ color: "hsla(220,15%,55%,1)" }}>HEIGHT</span>
            <span className="font-semibold text-glow" style={{ color: "hsl(191,100%,60%)" }}>#{stats?.height.toLocaleString() || "—"}</span>
          </div>
          <div className="h-5 w-px bg-white/[0.07]" />
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-[9px] uppercase tracking-widest" style={{ color: "hsla(220,15%,55%,1)" }}>TPS</span>
            <span className="font-semibold" style={{ color: "hsl(268,80%,72%)" }}>{(stats?.tps || 0).toFixed(2)}</span>
          </div>
          <div className="h-5 w-px bg-white/[0.07]" />
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-[9px] uppercase tracking-widest" style={{ color: "hsla(220,15%,55%,1)" }}>SUPPLY</span>
            <span className="font-semibold text-white/80">{(stats?.circulatingSupply || 0).toLocaleString()}<span className="text-white/30 ml-1">SEC</span></span>
          </div>
          <div className="h-5 w-px bg-white/[0.07]" />
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-full"
            style={{ background: "hsla(191,100%,52%,0.06)", border: "1px solid hsla(191,100%,52%,0.15)" }}>
            <span className="status-live" />
            <span className="text-[9px] font-mono uppercase tracking-widest" style={{ color: "hsl(191,100%,60%)" }}>LIVE</span>
          </div>
        </div>

        {/* Mobile toggle */}
        <button
          className="md:hidden p-2 text-muted-foreground hover:text-white transition-colors"
          onClick={() => setMobileOpen(!mobileOpen)}
          data-testid="button-mobile-menu"
        >
          <ChevronDown className={`w-5 h-5 transition-transform duration-300 ${mobileOpen ? "rotate-180" : ""}`} />
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className={`
          ${mobileOpen ? "flex" : "hidden"} md:flex
          w-60 flex-col border-r border-white/[0.05] p-3 gap-1
          absolute md:relative top-14 md:top-0 left-0 z-40 h-[calc(100vh-56px)] md:h-auto
        `}
          style={{ background: "hsla(222,28%,4%,0.95)", backdropFilter: "blur(20px)" }}>

          {/* Operator badge */}
          <div className="mb-3 px-3 py-2.5 rounded-xl"
            style={{
              background: "hsla(222,25%,9%,0.8)",
              border: "1px solid hsla(191,100%,52%,0.1)",
              boxShadow: "0 2px 16px hsla(222,30%,3%,0.4)"
            }}>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="w-6 h-6 rounded-full flex items-center justify-center"
                style={{ background: "linear-gradient(135deg, hsl(191,100%,52%), hsl(268,80%,65%))" }}>
                <Lock className="w-3 h-3 text-white" />
              </div>
              <span className="text-[9px] font-mono uppercase tracking-wider" style={{ color: "hsl(191,100%,60%)" }}>AUTHENTICATED</span>
            </div>
            <div className="font-mono text-[11px] truncate text-white/70">{user?.email || "Anonymous"}</div>
          </div>

          {/* Nav sections */}
          <nav className="flex-1 space-y-5 overflow-y-auto scrollbar-hide">
            {NAV_ITEMS.map((section) => (
              <div key={section.section}>
                <div className="px-3 mb-2 flex items-center gap-2">
                  <div className="flex-1 h-px" style={{
                    background: section.color === "cyan"
                      ? "linear-gradient(90deg, hsla(191,100%,52%,0.3), transparent)"
                      : "linear-gradient(90deg, hsla(268,80%,65%,0.3), transparent)"
                  }} />
                  <span className="text-[8px] font-mono uppercase tracking-[0.2em]"
                    style={{ color: section.color === "cyan" ? "hsl(191,100%,55%)" : "hsl(268,80%,68%)" }}>
                    {section.section}
                  </span>
                </div>
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const isActive = location === item.href;
                    const Icon = item.icon;
                    const isCyan = section.color === "cyan";
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                      >
                        <div
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-200 group relative`}
                          style={isActive ? {
                            background: isCyan
                              ? "hsla(191,100%,52%,0.1)"
                              : "hsla(268,80%,65%,0.1)",
                            border: `1px solid ${isCyan ? "hsla(191,100%,52%,0.25)" : "hsla(268,80%,65%,0.25)"}`,
                            boxShadow: isCyan ? "0 0 12px hsla(191,100%,52%,0.08)" : "0 0 12px hsla(268,80%,65%,0.08)"
                          } : {
                            border: "1px solid transparent"
                          }}
                          data-testid={`nav-${item.href.replace("/", "") || "dashboard"}`}
                        >
                          <Icon
                            className="w-4 h-4 shrink-0 transition-all duration-200"
                            style={{ color: isActive
                              ? (isCyan ? "hsl(191,100%,60%)" : "hsl(268,80%,72%)")
                              : "hsla(220,15%,55%,1)"
                            }}
                          />
                          <span
                            className="text-sm font-medium flex-1 transition-colors duration-200"
                            style={{ color: isActive ? "hsl(210,30%,96%)" : "hsla(220,15%,65%,1)" }}
                          >
                            {item.label}
                          </span>
                          {(item as any).badge && (
                            <span
                              className="text-[8px] font-mono px-1.5 py-0.5 rounded-full"
                              style={{
                                background: "hsla(191,100%,52%,0.12)",
                                color: "hsl(191,100%,60%)",
                                border: "1px solid hsla(191,100%,52%,0.2)"
                              }}
                            >
                              {(item as any).badge}
                            </span>
                          )}
                          {isActive && (
                            <div
                              className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-full"
                              style={{
                                background: isCyan
                                  ? "linear-gradient(to bottom, hsl(191,100%,60%), hsl(191,100%,40%))"
                                  : "linear-gradient(to bottom, hsl(268,80%,70%), hsl(268,80%,50%))",
                                boxShadow: isCyan ? "0 0 8px hsl(191,100%,52%)" : "0 0 8px hsl(268,80%,65%)"
                              }}
                            />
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
          <div className="pt-3 mt-2" style={{ borderTop: "1px solid hsla(220,22%,14%,1)" }}>
            <Button
              variant="ghost"
              className="w-full justify-start text-sm transition-all duration-200 group"
              style={{ color: "hsla(220,15%,55%,1)" }}
              onClick={() => logout()}
              data-testid="button-disconnect"
            >
              <LogOut className="w-4 h-4 mr-2 group-hover:text-red-400 transition-colors" />
              <span className="group-hover:text-red-400 transition-colors">Disconnect</span>
            </Button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 scrollbar-hide">
          <div className="max-w-7xl mx-auto animate-in">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
