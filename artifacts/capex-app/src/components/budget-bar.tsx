import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/format";

interface BudgetBarProps {
  committed: number;
  paid: number;
  total: number;
  className?: string;
  showLabels?: boolean;
}

export function BudgetBar({ committed, paid, total, className, showLabels }: BudgetBarProps) {
  const committedPct = total > 0 ? Math.min((committed / total) * 100, 100) : 0;
  const paidPct = total > 0 ? Math.min((paid / total) * 100, 100) : 0;

  return (
    <div className={cn("space-y-1", className)}>
      <div className="relative h-2 bg-muted rounded-full overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 bg-primary/30 rounded-full transition-all"
          style={{ width: `${committedPct}%` }}
        />
        <div
          className="absolute inset-y-0 left-0 bg-primary rounded-full transition-all"
          style={{ width: `${paidPct}%` }}
        />
      </div>
      {showLabels && (
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Committed {formatPercent(committedPct)}</span>
          <span>Paid {formatPercent(paidPct)}</span>
        </div>
      )}
    </div>
  );
}
