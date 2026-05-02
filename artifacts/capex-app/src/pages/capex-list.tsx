import { useState } from "react";
import { useListCapexItems, useListProjects } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { formatCurrency, formatCompactCurrency, formatPercent } from "@/lib/format";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Search, ExternalLink } from "lucide-react";

export default function CapexList() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const { data: items, isLoading } = useListCapexItems({ year: new Date().getFullYear() });

  const filtered = items?.filter((c) => {
    const matchSearch =
      c.capexCode.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase()) ||
      (c.projectCode ?? "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || c.status === statusFilter;
    return matchSearch && matchStatus;
  }) ?? [];

  const totalBudget = filtered.reduce((s, c) => s + c.approvedBudget, 0);
  const totalCommitted = filtered.reduce((s, c) => s + c.committedAmount, 0);

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="CAPEX Items"
        subtitle={`${filtered.length} lines · ${formatCompactCurrency(totalBudget)} total · ${formatCompactCurrency(totalCommitted)} committed`}
      />

      <div className="p-8 space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search CAPEX..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="on_hold">On Hold</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="space-y-2">{Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">No CAPEX items found</div>
        ) : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Code</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Project</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Budget</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Committed</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Remaining</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide w-32">Bar</th>
                  <th className="px-4 py-3 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((c) => (
                  <tr key={c.id} className={`hover:bg-muted/30 transition-colors ${c.parentCapexId ? "bg-muted/10" : ""}`}>
                    <td className="px-4 py-3 font-mono text-xs">{c.parentCapexId ? "↳ " : ""}{c.capexCode}</td>
                    <td className="px-4 py-3">
                      <Link href={`/projects/${c.projectId}`} className="text-xs text-muted-foreground hover:text-primary">{c.projectCode ?? "-"}</Link>
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate">{c.description}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.approvedBudget)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.committedAmount)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.remainingBudget)}</td>
                    <td className="px-4 py-3 w-32">
                      <BudgetBar committed={c.committedAmount} paid={c.paidAmount} total={c.approvedBudget || 1} />
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/capex/${c.id}`}>
                        <Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
