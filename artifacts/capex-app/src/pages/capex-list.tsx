import { useState } from "react";
import { useListCapexItems } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatCompactCurrency } from "@/lib/format";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Search, ExternalLink, ClipboardList } from "lucide-react";
import { useActiveUser } from "@/context/user-context";

export default function CapexList() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const { activeUser, isDepartment } = useActiveUser();
  const { data: items, isLoading } = useListCapexItems({ year: new Date().getFullYear() });

  const filtered = (items ?? []).filter((c) => {
    if (isDepartment && activeUser?.department) {
      if (c.category !== activeUser.department) return false;
    }
    const matchSearch =
      c.capexCode.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalBudget = filtered.reduce((s, c) => s + c.approvedBudget, 0);
  const totalCommitted = filtered.reduce((s, c) => s + c.committedAmount, 0);

  const pageTitle = isDepartment
    ? `${activeUser?.department ?? "Department"} Budget Lines`
    : "CAPEX Items";

  const pageSubtitle = isDepartment
    ? `${filtered.length} lines — submit asset number requests to finance`
    : `${filtered.length} lines · ${formatCompactCurrency(totalBudget)} total · ${formatCompactCurrency(totalCommitted)} committed`;

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader title={pageTitle} subtitle={pageSubtitle} />

      <div className="p-8 space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder={isDepartment ? "Search budget lines..." : "Search CAPEX..."}
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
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
          <div className="text-center py-16 text-muted-foreground">
            <ClipboardList className="w-10 h-10 mx-auto mb-3 opacity-20" />
            <p className="font-medium text-sm">No budget lines found</p>
            {isDepartment && (
              <p className="text-xs mt-1">
                No CAPEX lines are assigned to {activeUser?.department ?? "your department"} yet.
              </p>
            )}
          </div>
        ) : isDepartment ? (
          /* ── Department restricted table (no budget values) ── */
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Code</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Category</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                  <th className="px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide text-right">Request Assets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs">{c.capexCode}</td>
                    <td className="px-4 py-3 max-w-xs">{c.description}</td>
                    <td className="px-4 py-3">
                      {c.category && (
                        <Badge variant="secondary" className="text-xs font-normal">{c.category}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/capex/${c.id}`}>
                        <Button size="sm" variant="outline" className="gap-1.5 text-xs h-7">
                          <ClipboardList className="w-3 h-3" /> Submit Request
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* ── Full table (budget_controller / owner / finance) ── */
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
