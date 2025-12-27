import { useBlocks } from "@/hooks/use-chain";
import { format } from "date-fns";
import { Box, Search, Layers } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function Explorer() {
  const { data: blocks, isLoading } = useBlocks(20);
  const [search, setSearch] = useState("");

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-end md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-2">BLOCK_EXPLORER</h2>
          <p className="text-muted-foreground font-mono">Ledger Transparency Interface</p>
        </div>
        
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Search by Block Hash / Height..." 
            className="pl-10 cyber-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="glass-panel rounded-xl overflow-hidden border border-white/5">
        <Table>
          <TableHeader className="bg-white/5">
            <TableRow className="border-white/5 hover:bg-white/5">
              <TableHead className="w-[100px] text-primary">HEIGHT</TableHead>
              <TableHead>HASH</TableHead>
              <TableHead>MINER</TableHead>
              <TableHead className="text-right">TXS</TableHead>
              <TableHead className="text-right">SIZE</TableHead>
              <TableHead className="text-right">TIME</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-10 animate-pulse text-primary">
                  LOADING LEDGER DATA...
                </TableCell>
              </TableRow>
            ) : (
              blocks?.map((block) => (
                <TableRow key={block.hash} className="border-white/5 hover:bg-white/5 font-mono text-sm">
                  <TableCell className="text-primary font-bold">
                    <Link href={`/block/${block.hash}`}>
                      <span className="cursor-pointer hover:underline">#{block.height}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-[200px] truncate">
                    {block.hash}
                  </TableCell>
                  <TableCell className="max-w-[150px] truncate text-secondary">
                    {block.minerAddress}
                  </TableCell>
                  <TableCell className="text-right">{block.transactionCount}</TableCell>
                  <TableCell className="text-right">{block.size} B</TableCell>
                  <TableCell className="text-right text-muted-foreground">
                    {format(new Date(block.timestamp!), 'HH:mm:ss')}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      
      <div className="flex justify-center mt-4">
        <Button variant="outline" className="border-white/10 hover:bg-white/5">Load More History</Button>
      </div>
    </div>
  );
}
