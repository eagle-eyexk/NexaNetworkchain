import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";

export function useMyWallet() {
  return useQuery({
    queryKey: [api.wallet.me.path],
    queryFn: async () => {
      const res = await fetch(api.wallet.me.path, { credentials: "include" });
      if (res.status === 401) throw new Error("Unauthorized");
      if (res.status === 404) return null; // Wallet doesn't exist yet
      if (!res.ok) throw new Error("Failed to fetch wallet");
      // Use parse only if schema matches response structure strictly, 
      // or just return json if we trust backend (safer for quick fix)
      return await res.json();
    },
    retry: false,
  });
}

export function useWalletTransactions() {
  return useQuery({
    queryKey: [api.wallet.transactions.path],
    queryFn: async () => {
      const res = await fetch(api.wallet.transactions.path, { credentials: "include" });
      if (res.status === 401) throw new Error("Unauthorized");
      if (!res.ok) throw new Error("Failed to fetch transactions");
      return await res.json();
    },
  });
}

export function useCreateWallet() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const res = await fetch(api.wallet.create.path, {
        method: api.wallet.create.method,
        credentials: "include",
      });
      if (!res.ok) {
        if (res.status === 409) throw new Error("Wallet already exists");
        const data = await res.json();
        throw new Error(data.message || "Failed to create wallet");
      }
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Wallet Created",
        description: "Your secure identity has been established.",
      });
      queryClient.invalidateQueries({ queryKey: [api.wallet.me.path] });
    },
    onError: (error) => {
      toast({
        title: "Creation Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useTransfer() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: { toAddress: string; amount: number }) => {
      const res = await fetch(api.wallet.transfer.path, {
        method: api.wallet.transfer.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Transfer failed");
      }
      return await res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Transfer Initiated",
        description: `Tx Hash: ${data.hash}`,
      });
      queryClient.invalidateQueries({ queryKey: [api.wallet.me.path] });
      queryClient.invalidateQueries({ queryKey: [api.wallet.transactions.path] });
    },
    onError: (error: Error) => {
      toast({
        title: "Transfer Failed",
        description: error.message,
        variant: "destructive",
      });
    },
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
        const data = await res.json();
        throw new Error(data.message || "Faucet failed");
      }
      return await res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Faucet Drip Successful",
        description: `Received ${data.amount} SEC.`,
      });
      queryClient.invalidateQueries({ queryKey: [api.wallet.me.path] });
      queryClient.invalidateQueries({ queryKey: [api.wallet.transactions.path] });
    },
    onError: (error: Error) => {
      toast({
        title: "Faucet Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}
