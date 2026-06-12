import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import WalletPage from "./pages/Wallet";
import Explorer from "./pages/Explorer";
import Nodes from "./pages/Nodes";
import ChatPage from "./pages/Chat";
import NotFound from "./pages/not-found";

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) window.location.href = "/api/login";
  }, [user, isLoading]);

  useEffect(() => {
    if (user) {
      fetch("/api/wallet/autoprovision", { method: "POST", credentials: "include" }).catch(() => {});
    }
  }, [user]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center flex-col gap-4">
        <img src="/favicon.png" alt="NEXA" className="w-16 h-16 animate-pulse-slow" />
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
        <div className="font-mono text-xs text-muted-foreground">Connecting to NEXA Network...</div>
      </div>
    );
  }

  if (!user) return null;
  return <Component />;
}

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={() => <ProtectedRoute component={Dashboard} />} />
        <Route path="/wallet" component={() => <ProtectedRoute component={WalletPage} />} />
        <Route path="/explorer" component={() => <ProtectedRoute component={Explorer} />} />
        <Route path="/nodes" component={() => <ProtectedRoute component={Nodes} />} />
        <Route path="/chat" component={() => <ProtectedRoute component={ChatPage} />} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
