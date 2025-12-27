import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: ReactNode;
  trend?: string;
  className?: string;
  glow?: boolean;
}

export function StatCard({ label, value, icon, trend, className, glow }: StatCardProps) {
  return (
    <div className={cn(
      "glass-panel rounded-lg p-6 relative overflow-hidden group transition-all duration-300 hover:border-primary/30",
      className
    )}>
      {glow && (
        <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 blur-3xl rounded-full -mr-16 -mt-16 pointer-events-none" />
      )}
      
      <div className="flex justify-between items-start mb-2">
        <div className="text-xs uppercase tracking-widest text-muted-foreground font-mono">{label}</div>
        {icon && <div className="text-primary/80">{icon}</div>}
      </div>
      
      <div className={cn(
        "text-2xl md:text-3xl font-bold font-mono tracking-tight",
        glow && "text-glow text-primary"
      )}>
        {value}
      </div>
      
      {trend && (
        <div className="text-xs text-secondary mt-2 font-mono flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
          {trend}
        </div>
      )}
    </div>
  );
}
