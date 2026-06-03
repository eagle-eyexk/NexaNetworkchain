import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

// Layout & Pages
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import WalletPage from "./pages/Wallet";
import Explorer from "./pages/Explorer";
import Nodes from "./pages/Nodes";
import Security from "./pages/Security";
import MEVAnalyzerPage from "./pages/MEVAnalyzer";
import RiskScorerPage from "./pages/RiskScorer";
import EventStreamPage from "./pages/EventStream";
import NotFound from "./pages/not-found";

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      window.location.href = "/api/login";
    }
  }, [user, isLoading]);

  // Auto-provision wallet on login
  useEffect(() => {
    if (user) {
      fetch("/api/wallet/autoprovision", { method: "POST", credentials: "include" })
        .catch(() => {});
    }
  }, [user]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center flex-col gap-4">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
        <div className="font-mono text-xs text-muted-foreground animate-pulse">AUTHENTICATING_IDENTITY...</div>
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
        <Route path="/security" component={() => <ProtectedRoute component={Security} />} />
        <Route path="/mev" component={() => <ProtectedRoute component={MEVAnalyzerPage} />} />
        <Route path="/risk" component={() => <ProtectedRoute component={RiskScorerPage} />} />
        <Route path="/events" component={() => <ProtectedRoute component={EventStreamPage} />} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
