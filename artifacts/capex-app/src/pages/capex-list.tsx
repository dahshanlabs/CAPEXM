import { useState } from "react";
import { useListCapexItems } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { formatCurrency, formatCompactCurrency } from "@/lib/format";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Search, ExternalLink, ClipboardList, ArrowRightLeft } from "lucide-react";
import { useActiveUser } from "@/context/user-context";
import { itemBelongsToDept } from "@/lib/departments";
import { cn } from "@/lib/utils";

// Category colour accents
const CATEGORY_STYLES: Record<string, string> = {
  "Buildings":              "bg-sky-500/10 text-sky-600 border-sky-500/20",
  "Machinery & Equipment":  "bg-violet-500/10 text-violet-600 border-violet-500/20",
  "Lab Equipment":          "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  "Tools":                  "bg-orange-500/10 text-orange-600 border-orange-500/20",
  "Fixtures & Furniture":   "bg-amber-500/10 text-amber-600 border-amber-500/20",
};

function CategoryBadge({ category }: { category?: string | null }) {
  if (!category) return null;
  const cls = CATEGORY_STYLES[category] ?? "bg-muted/60 text-muted-foreground border-border";
  return (
    <Badge variant="outline" className={cn("text-[10px] font-semibold whitespace-nowrap", cls)}>
      {category}
    </Badge>
  );
}

export default function CapexList() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const { activeUser, isDepartment } = useActiveUser();
  const { data: items, isLoading } = useListCapexItems({ year: new Date().getFullYear() });

  const filtered = (items ?? []).filter((c) => {
    // Department-scoped view: filter by cost_center_code mapping
    if (isDepartment && activeUser?.department) {
      if (!itemBelongsToDept(
        { costCenterCode: c.costCenterCode ?? null, category: c.category ?? null },
        activeUser.department
      )) return false;
    }
    const matchSearch =
      c.capexCode.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalBudget    = filtered.reduce((s, c) => s + c.approvedBudget, 0);
  const totalCommitted = filtered.reduce((s, c) => s + c.committedAmount, 0);
  const totalPaid      = filtered.reduce((s, c) => s + c.paidAmount, 0);

  const pageTitle = isDepartment
    ? `${activeUser?.department ?? "Department"} Budget Lines`
    : "CAPEX Items";

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title={pageTitle}
        subtitle={
          isDepartment
            ? `${filtered.length} lines — submit asset number requests to finance`
            : `${filtered.length} lines · ${formatCompactCurrency(totalBudget)} total`
        }
        actions={
          !isDepartment ? (
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary/40 inline-block" />
                Committed: <strong className="text-foreground ml-0.5">{formatCompactCurrency(totalCommitted)}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary inline-block" />
                Paid: <strong className="text-foreground ml-0.5">{formatCompactCurrency(totalPaid)}</strong>
              </span>
            </div>
          ) : undefined
        }
      />

      <div className="p-8 space-y-5">

        {/* Search & filter bar */}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder={isDepartment ? "Search budget lines..." : "Search by code or description..."}
              className="pl-9 bg-background border-border/70 focus-visible:border-primary/60"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {!isDepartment && (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40 border-border/70">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="on_hold">On Hold</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="space-y-2">
            {Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">
            <ClipboardList className="w-12 h-12 mx-auto mb-3 opacity-15" />
            <p className="font-semibold text-sm">No budget lines found</p>
            {isDepartment && (
              <p className="text-xs mt-1 text-muted-foreground/70">
                No CAPEX lines are assigned to {activeUser?.department ?? "your department"} yet.
              </p>
            )}
          </div>
        ) : isDepartment ? (
          <DeptTable items={filtered} />
        ) : (
          <FullTable items={filtered} />
        )}
      </div>
    </div>
  );
}

function DeptTable({ items }: { items: any[] }) {
  return (
    <div className="border border-border/60 rounded-xl overflow-hidden shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-muted/30 border-b border-border/60">
          <tr>
            {["Code", "Description", "Asset Type", "Status", "Request"].map((h, i) => (
              <th
                key={h}
                className={cn(
                  "px-4 py-3 text-[10px] font-bold text-muted-foreground uppercase tracking-widest",
                  i === 4 ? "text-right" : "text-left"
                )}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/40">
          {items.map((c) => (
            <tr key={c.id} className="hover:bg-muted/20 transition-colors group">
              <td className="px-4 py-3 font-mono text-xs font-semibold text-muted-foreground whitespace-nowrap">
                {c.capexCode}
              </td>
              <td className="px-4 py-3 font-medium text-sm">
                <span className="line-clamp-2 leading-snug">{c.description}</span>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <CategoryBadge category={c.category} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <StatusBadge status={c.status} />
              </td>
              <td className="px-4 py-3 text-right">
                <Link href={`/capex/${c.id}`}>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs h-7 border-primary/30 text-primary hover:bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <ClipboardList className="w-3 h-3" /> Submit Request
                  </Button>
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FullTable({ items }: { items: any[] }) {
  return (
    <div className="border border-border/60 rounded-xl overflow-hidden shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-muted/30 border-b border-border/60">
          <tr>
            {[
              { label: "Code",        align: "left"  },
              { label: "Project",     align: "left"  },
              { label: "Description", align: "left"  },
              { label: "Asset Type",  align: "left"  },
              { label: "Status",      align: "left"  },
              { label: "Budget",      align: "right" },
              { label: "Committed",   align: "right" },
              { label: "Remaining",   align: "right" },
              { label: "Utilisation", align: "left"  },
              { label: "",            align: "left"  },
            ].map(({ label, align }) => (
              <th
                key={label}
                className={cn(
                  "px-4 py-3 text-[10px] font-bold text-muted-foreground uppercase tracking-widest whitespace-nowrap",
                  align === "right" ? "text-right" : "text-left"
                )}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/40">
          {items.map((c) => {
            const isChild  = !!c.parentCapexId;
            const utilPct  = c.approvedBudget > 0 ? (c.committedAmount / c.approvedBudget) * 100 : 0;
            const overBudget = utilPct > 100;
            return (
              <tr
                key={c.id}
                className={cn(
                  "hover:bg-muted/20 transition-colors group",
                  isChild ? "bg-muted/[0.04]" : ""
                )}
              >
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {isChild && (
                      <ArrowRightLeft className="w-3 h-3 text-muted-foreground/40 shrink-0 rotate-90" />
                    )}
                    <span className={cn("font-mono text-xs", isChild ? "text-muted-foreground" : "font-semibold text-foreground/80")}>
                      {c.capexCode}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <Link href={`/projects/${c.projectId}`} className="text-xs text-primary/70 hover:text-primary font-medium transition-colors">
                    {c.projectCode ?? "—"}
                  </Link>
                </td>
                <td className="px-4 py-3 max-w-[240px]">
                  <span className="text-sm text-foreground/90 leading-tight line-clamp-1">{c.description}</span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <CategoryBadge category={c.category} />
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <StatusBadge status={c.status} />
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground whitespace-nowrap">
                  {formatCurrency(c.approvedBudget)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-foreground whitespace-nowrap">
                  {formatCurrency(c.committedAmount)}
                </td>
                <td className={cn("px-4 py-3 text-right font-mono text-xs font-semibold whitespace-nowrap", overBudget ? "text-red-500" : "text-emerald-500")}>
                  {formatCurrency(c.remainingBudget)}
                </td>
                <td className="px-4 py-3 w-28">
                  <div className="space-y-0.5">
                    <BudgetBar
                      committed={c.committedAmount}
                      paid={c.paidAmount}
                      total={c.approvedBudget || 1}
                    />
                    <p className="text-[9px] text-muted-foreground/60 text-right">{utilPct.toFixed(0)}%</p>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Link href={`/capex/${c.id}`}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="w-7 h-7 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-primary/10 hover:text-primary"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </Button>
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
