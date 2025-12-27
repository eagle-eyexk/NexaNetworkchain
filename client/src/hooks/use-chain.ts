import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";

export function useChainStats() {
  return useQuery({
    queryKey: [api.chain.stats.path],
    queryFn: async () => {
      const res = await fetch(api.chain.stats.path);
      if (!res.ok) throw new Error("Failed to fetch chain stats");
      return api.chain.stats.responses[200].parse(await res.json());
    },
    refetchInterval: 5000, // Live updates
  });
}

export function useBlocks(limit = 10) {
  return useQuery({
    queryKey: [api.chain.blocks.path, limit],
    queryFn: async () => {
      const url = `${api.chain.blocks.path}?limit=${limit}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch blocks");
      return api.chain.blocks.responses[200].parse(await res.json());
    },
    refetchInterval: 5000,
  });
}

export function useBlock(hash: string) {
  return useQuery({
    queryKey: [api.chain.block.path, hash],
    queryFn: async () => {
      const url = buildUrl(api.chain.block.path, { hash });
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch block");
      return api.chain.block.responses[200].parse(await res.json());
    },
    enabled: !!hash,
  });
}

export function useFaucet() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await fetch(api.faucet.drip.path, {
        method: api.faucet.drip.method,
        credentials: "include",
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Faucet failed");
      }
      return api.faucet.drip.responses[200].parse(await res.json());
    },
    onSuccess: (data) => {
      toast({
        title: "Faucet Success",
        description: `Received ${data.amount} SEC. Tx: ${data.txHash.slice(0, 8)}...`,
        variant: "default",
      });
      queryClient.invalidateQueries({ queryKey: [api.wallet.me.path] });
      queryClient.invalidateQueries({ queryKey: [api.wallet.transactions.path] });
    },
    onError: (error) => {
      toast({
        title: "Faucet Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}
