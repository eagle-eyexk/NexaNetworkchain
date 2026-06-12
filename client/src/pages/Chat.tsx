import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMyWallet } from "@/hooks/use-wallet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { MessageSquareLock, Send, Plus, Lock, Coins, Shield, ChevronRight, Loader2, AlertCircle, ShieldCheck } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { format } from "date-fns";

interface Conversation { conversationId: string; participantA: string; participantB: string; myAddress: string; lastMessageAt: string; }
interface Message { messageId: string; senderAddress: string; plaintext: string; tokenCost: number; sentAt: string; sequenceNumber: number; }
interface FeePreview { fee: number; breakdown: { base: number; byteFee: number; encryptionFee: number; total: number; }; }

function shortAddr(a: string) { return a.slice(0, 8) + "…" + a.slice(-6); }

export default function ChatPage() {
  const { data: wallet } = useMyWallet();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [message, setMessage] = useState("");
  const [feePreview, setFeePreview] = useState<FeePreview | null>(null);
  const [newRecipient, setNewRecipient] = useState("");
  const [showNewConv, setShowNewConv] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: conversations = [] } = useQuery<Conversation[]>({
    queryKey: ["/api/chat/conversations"],
    refetchInterval: 5000,
  });

  const { data: messages = [], isLoading: msgsLoading } = useQuery<Message[]>({
    queryKey: ["/api/chat/conversations", activeConv?.conversationId, "messages"],
    queryFn: () => activeConv ? fetch(`/api/chat/conversations/${activeConv.conversationId}/messages`, { credentials: "include" }).then(r => r.json()) : Promise.resolve([]),
    enabled: !!activeConv,
    refetchInterval: 3000,
  });

  // Fee preview (debounced)
  useEffect(() => {
    if (!message.trim()) { setFeePreview(null); return; }
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/chat/fee", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }), credentials: "include" });
        if (r.ok) setFeePreview(await r.json());
      } catch {}
    }, 350);
    return () => clearTimeout(t);
  }, [message]);

  // Scroll to bottom on new messages
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  // WebSocket for real-time delivery
  useEffect(() => {
    if (!wallet?.address) return;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?address=${wallet.address}`);
    ws.onmessage = (e) => {
      const { type } = JSON.parse(e.data);
      if (type === 'NEW_MESSAGE') {
        qc.invalidateQueries({ queryKey: ["/api/chat/conversations"] });
        if (activeConv) qc.invalidateQueries({ queryKey: ["/api/chat/conversations", activeConv.conversationId, "messages"] });
      }
    };
    return () => ws.close();
  }, [wallet?.address, activeConv]);

  const sendMsg = useMutation({
    mutationFn: () => apiRequest("POST", "/api/chat/send", { recipientAddress: activeConv!.participantA === wallet!.address ? activeConv!.participantB : activeConv!.participantA, message }),
    onSuccess: () => {
      setMessage(""); setFeePreview(null);
      qc.invalidateQueries({ queryKey: ["/api/chat/conversations", activeConv?.conversationId, "messages"] });
      qc.invalidateQueries({ queryKey: ["/api/wallet/me"] });
    },
    onError: (e: any) => toast({ title: "Send failed", description: e.message || "Insufficient balance or network error", variant: "destructive" }),
  });

  const createConv = useMutation({
    mutationFn: () => apiRequest("POST", "/api/chat/conversations", { recipientAddress: newRecipient }),
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ["/api/chat/conversations"] });
      setShowNewConv(false); setNewRecipient("");
      setActiveConv(data);
    },
    onError: (e: any) => toast({ title: "Error", description: e.message || "Address not found", variant: "destructive" }),
  });

  if (!wallet) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center gap-6">
        <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center border border-primary/20">
          <MessageSquareLock className="w-10 h-10 text-primary" />
        </div>
        <h2 className="text-2xl font-bold" style={{ fontFamily: "var(--font-display)" }}>Wallet Required</h2>
        <p className="text-muted-foreground max-w-sm">You need a NEXA wallet to use SecureChat. Each message is triple-encrypted and costs a small NEXA fee.</p>
      </div>
    );
  }

  const recipientAddress = activeConv ? (activeConv.participantA === wallet.address ? activeConv.participantB : activeConv.participantA) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gradient" style={{ fontFamily: "var(--font-display)" }}>SecureChat</h1>
          <p className="text-sm text-muted-foreground mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3 h-3" /> AES-256-GCM × 3 layers · Token-gated messaging
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/8 border border-primary/15">
            <Coins className="w-3.5 h-3.5 text-primary" />
            <span className="text-sm font-semibold text-primary font-mono">{wallet.balance.toLocaleString()} NEXA</span>
          </div>
          <Button size="sm" onClick={() => setShowNewConv(true)}
            className="bg-primary hover:bg-primary/90 text-white gap-2 shadow-sm">
            <Plus className="w-4 h-4" /> New Chat
          </Button>
        </div>
      </div>

      {/* New conversation dialog */}
      {showNewConv && (
        <div className="card-neon p-5 rounded-xl space-y-3">
          <h3 className="font-semibold text-sm">Start conversation with NEXA address</h3>
          <div className="flex gap-2">
            <Input placeholder="0x..." value={newRecipient} onChange={e => setNewRecipient(e.target.value)}
              className="font-mono text-sm cyber-input flex-1" data-testid="input-recipient" />
            <Button onClick={() => createConv.mutate()} disabled={!newRecipient || createConv.isPending}
              className="bg-primary text-white" data-testid="button-start-chat">
              {createConv.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Start"}
            </Button>
            <Button variant="outline" onClick={() => { setShowNewConv(false); setNewRecipient(""); }}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Triple-encryption callout */}
      <div className="rounded-xl p-4 flex items-start gap-3" style={{ background: "hsla(200,100%,40%,0.04)", border: "1px solid hsla(200,100%,40%,0.12)" }}>
        <ShieldCheck className="w-5 h-5 text-primary mt-0.5 shrink-0" />
        <div className="text-sm">
          <span className="font-semibold text-primary">Triple-layer encryption active.</span>
          <span className="text-muted-foreground ml-1.5">Layer 1: AES-256-GCM → Layer 2: AES-256-CBC → Layer 3: AES-256-GCM (HKDF-derived keys). The server never sees plaintext. Cost: <strong className="text-foreground">10 NEXA base + 1/50 chars + 15 NEXA encryption fee.</strong></span>
        </div>
      </div>

      {/* Main layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" style={{ height: "calc(100vh - 340px)", minHeight: 420 }}>

        {/* Conversation list */}
        <div className="md:col-span-1 bg-white rounded-2xl border border-border overflow-hidden flex flex-col" style={{ boxShadow: "var(--shadow-card)" }}>
          <div className="px-4 py-3 border-b border-border">
            <h3 className="font-semibold text-sm text-foreground">Conversations</h3>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground text-sm">No conversations yet.<br />Click <strong>New Chat</strong> to start.</div>
            ) : (
              conversations.map(conv => {
                const other = conv.participantA === wallet.address ? conv.participantB : conv.participantA;
                const isActive = activeConv?.conversationId === conv.conversationId;
                return (
                  <button key={conv.conversationId} onClick={() => setActiveConv(conv)}
                    className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50 transition-colors border-b border-border/50"
                    style={isActive ? { background: "hsla(200,100%,40%,0.06)", borderLeft: "3px solid hsl(200 100% 40%)" } : {}}
                    data-testid={`conv-${conv.conversationId.slice(0, 8)}`}>
                    <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                      style={{ background: "linear-gradient(135deg, hsl(200 100% 40%), hsl(210 80% 55%))" }}>
                      <Lock className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate font-mono">{shortAddr(other)}</div>
                      <div className="text-[10px] text-muted-foreground">{format(new Date(conv.lastMessageAt), "MMM d, HH:mm")}</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Message area */}
        <div className="md:col-span-2 bg-white rounded-2xl border border-border flex flex-col overflow-hidden" style={{ boxShadow: "var(--shadow-card)" }}>
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 p-8">
              <div className="w-16 h-16 rounded-full bg-primary/8 flex items-center justify-center">
                <MessageSquareLock className="w-8 h-8 text-primary/60" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Select a conversation</h3>
                <p className="text-sm text-muted-foreground mt-1">Choose from the left or start a new encrypted chat.</p>
              </div>
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="px-5 py-3.5 border-b border-border flex items-center gap-3">
                <div className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: "linear-gradient(135deg, hsl(200 100% 40%), hsl(210 80% 55%))" }}>
                  <Lock className="w-3.5 h-3.5 text-white" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold font-mono">{recipientAddress ? shortAddr(recipientAddress) : "—"}</div>
                  <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Shield className="w-2.5 h-2.5" /> AES-256-GCM × AES-256-CBC × AES-256-GCM
                  </div>
                </div>
                <span className="crypto-badge">3×ENCRYPTED</span>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin">
                {msgsLoading ? (
                  <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
                ) : messages.length === 0 ? (
                  <div className="text-center text-muted-foreground text-sm py-10">No messages yet. Send the first encrypted message.</div>
                ) : (
                  messages.map(msg => {
                    const isMine = msg.senderAddress === wallet.address;
                    return (
                      <div key={msg.messageId} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                        <div className="max-w-[75%] space-y-1">
                          <div className={isMine ? "msg-sent px-4 py-2.5 text-sm" : "msg-received px-4 py-2.5 text-sm"}>
                            {msg.plaintext}
                          </div>
                          <div className={`flex items-center gap-1.5 text-[10px] text-muted-foreground ${isMine ? "justify-end" : ""}`}>
                            <Lock className="w-2.5 h-2.5" />
                            <span>{format(new Date(msg.sentAt), "HH:mm")}</span>
                            {isMine && <span className="text-primary font-mono">{msg.tokenCost} NEXA</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Input area */}
              <div className="p-4 border-t border-border space-y-2">
                {feePreview && (
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground px-1">
                    <Coins className="w-3 h-3 text-primary" />
                    <span>Fee: <strong className="text-primary">{feePreview.fee} NEXA</strong></span>
                    <span className="text-border">|</span>
                    <span>Base {feePreview.breakdown.base} + Chars {feePreview.breakdown.byteFee} + Encrypt {feePreview.breakdown.encryptionFee}</span>
                    {wallet.balance < feePreview.fee && (
                      <span className="text-destructive flex items-center gap-1 ml-auto">
                        <AlertCircle className="w-3 h-3" /> Insufficient balance
                      </span>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <Textarea
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (message.trim() && !sendMsg.isPending) sendMsg.mutate(); }}}
                    placeholder="Write message… (Enter to send, Shift+Enter for newline)"
                    className="resize-none text-sm min-h-[60px] max-h-[120px] cyber-input"
                    data-testid="input-message"
                    rows={2}
                  />
                  <Button
                    onClick={() => sendMsg.mutate()}
                    disabled={!message.trim() || sendMsg.isPending || (feePreview ? wallet.balance < feePreview.fee : false)}
                    className="bg-primary hover:bg-primary/90 text-white self-end px-4 py-6 shadow-sm"
                    data-testid="button-send"
                  >
                    {sendMsg.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
