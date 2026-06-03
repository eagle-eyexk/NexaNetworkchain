import { useMyWallet, useCreateWallet, useTransfer, useWalletTransactions, useFaucet } from "@/hooks/use-wallet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Loader2, Copy, ArrowUpRight, ArrowDownLeft, Coins, ShieldCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

const transferSchema = z.object({
  toAddress: z.string().min(10, "Invalid address"),
  amount: z.coerce.number().min(0.000001, "Amount must be positive"),
});

export default function WalletPage() {
  const { data: wallet, isLoading } = useMyWallet();
  const { mutate: createWallet, isPending: isCreating } = useCreateWallet();
  const { mutate: faucet, isPending: isDripping } = useFaucet();
  const { toast } = useToast();

  if (isLoading) return <div className="p-10 flex justify-center"><Loader2 className="animate-spin w-10 h-10 text-primary" /></div>;

  if (!wallet) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center space-y-6">
        <div className="w-24 h-24 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20 animate-pulse-slow">
          <ShieldCheck className="w-12 h-12 text-primary" />
        </div>
        <h2 className="text-3xl font-bold font-mono">NO IDENTITY DETECTED</h2>
        <p className="max-w-md text-muted-foreground">
          To interact with the Secure Chain, you must establish a sovereign identity on the network.
          This will generate your cryptographic keys.
        </p>
        <Button 
          size="lg" 
          onClick={() => createWallet()} 
          disabled={isCreating}
          className="bg-primary text-black font-bold hover:bg-primary/90 shadow-lg shadow-primary/25"
        >
          {isCreating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          ESTABLISH IDENTITY
        </Button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Left Column: Wallet Card & Send Form */}
      <div className="space-y-6 lg:col-span-2">
        {/* Wallet Card */}
        <div className="glass-panel p-8 rounded-2xl relative overflow-hidden border border-primary/20 bg-gradient-to-br from-card to-black">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <Coins className="w-32 h-32" />
          </div>
          
          <div className="relative z-10">
            <div className="text-sm text-muted-foreground uppercase tracking-widest mb-1">Total Balance</div>
            <div className="text-4xl md:text-5xl font-mono font-bold text-primary text-glow mb-6">
              {wallet.balance.toLocaleString()} <span className="text-xl text-white/50">SEC</span>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-muted-foreground uppercase">Public Address</div>
              <div className="flex items-center gap-2 bg-black/40 p-3 rounded border border-white/10 font-mono text-sm break-all">
                {wallet.address}
                <Button variant="ghost" size="icon" className="h-6 w-6 ml-auto" onClick={() => {
                  navigator.clipboard.writeText(wallet.address);
                  toast({ description: "Address copied to clipboard" });
                }}>
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            </div>

            <div className="mt-8 flex gap-4">
               <Button 
                 variant="outline" 
                 className="border-secondary/50 text-secondary hover:bg-secondary/10"
                 onClick={() => faucet()}
                 disabled={isDripping}
               >
                 {isDripping ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Coins className="mr-2 h-4 w-4" />}
                 Faucet (Testnet)
               </Button>
            </div>
          </div>
        </div>

        {/* Send Form */}
        <Card className="bg-card/50 border-white/5 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="font-mono text-lg flex items-center gap-2">
              <ArrowUpRight className="w-5 h-5 text-destructive" />
              INITIATE_TRANSFER
            </CardTitle>
          </CardHeader>
          <CardContent>
            <TransferForm />
          </CardContent>
        </Card>
      </div>

      {/* Right Column: Transaction History */}
      <div className="lg:col-span-1">
        <TransactionHistory />
      </div>
    </div>
  );
}

function TransferForm() {
  const { mutate: transfer, isPending } = useTransfer();
  const form = useForm<z.infer<typeof transferSchema>>({
    resolver: zodResolver(transferSchema),
    defaultValues: {
      toAddress: "",
      amount: 0,
    },
  });

  function onSubmit(data: z.infer<typeof transferSchema>) {
    transfer(data, {
      onSuccess: () => form.reset(),
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="toAddress"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Recipient Address</FormLabel>
              <FormControl>
                <Input placeholder="0x..." {...field} className="cyber-input" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="amount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Amount (SEC)</FormLabel>
              <FormControl>
                <Input type="number" step="0.000001" {...field} className="cyber-input" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button 
          type="submit" 
          disabled={isPending}
          className="w-full bg-white text-black font-bold hover:bg-gray-200"
        >
          {isPending ? "SIGNING..." : "SIGN & SEND TRANSACTION"}
        </Button>
      </form>
    </Form>
  );
}

function TransactionHistory() {
  const { data: transactions, isLoading } = useWalletTransactions();
  const { data: wallet } = useMyWallet();

  if (isLoading) return <div className="animate-pulse h-64 bg-white/5 rounded-xl" />;

  return (
    <div className="glass-panel rounded-xl h-full flex flex-col border border-white/5">
      <div className="p-4 border-b border-white/5 font-bold font-mono text-lg">HISTORY</div>
      <div className="flex-1 overflow-y-auto p-2 space-y-2 scrollbar-thin max-h-[500px]">
        {!transactions?.length ? (
          <div className="text-center text-muted-foreground py-10">No records found</div>
        ) : (
          transactions.map((tx: any) => {
            const isIncoming = tx.toAddress === wallet?.address;
            return (
              <div key={tx.hash} className="bg-black/20 p-3 rounded border border-white/5 hover:bg-white/5 transition-colors">
                <div className="flex justify-between items-start mb-2">
                  <div className={`p-1.5 rounded-full ${isIncoming ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive'}`}>
                    {isIncoming ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div className="text-right">
                    <div className={`font-mono font-bold ${isIncoming ? 'text-primary' : 'text-white'}`}>
                      {isIncoming ? "+" : "-"}{tx.amount} SEC
                    </div>
                    <div className="text-[10px] text-muted-foreground">{format(new Date(tx.timestamp!), 'MMM d, HH:mm')}</div>
                  </div>
                </div>
                <div className="font-mono text-[10px] text-muted-foreground truncate">
                  Hash: {tx.hash}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
