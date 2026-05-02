import { useState } from "react";
import { useListBudgetRequests } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { Link } from "wouter";
import { Plus, Search, ExternalLink } from "lucide-react";

export default function BudgetRequests() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const { data: requests, isLoading } = useListBudgetRequests({});

  const filtered = requests?.filter((r) => {
    const matchSearch =
      r.purpose.toLowerCase().includes(search.toLowerCase()) ||
      (r.capexCode ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (r.vendorName ?? "").toLowerCase().includes(search.toLowerCase());
    return matchSearch && (statusFilter === "all" || r.status === statusFilter);
  }) ?? [];

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Budget Requests"
        subtitle="Workflow for budget approval"
        actions={
          <Link href="/budget-requests/new">
            <Button size="sm" className="gap-1.5"><Plus className="w-3.5 h-3.5" /> New Request</Button>
          </Link>
        }
      />
      <div className="p-8 space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search requests..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {isLoading ? (
          <div className="space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">No budget requests found</div>
        ) : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">CAPEX</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Purpose</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Vendor</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Amount</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Requested By</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Date</th>
                  <th className="px-4 py-3 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs">{r.capexCode ?? "-"}</td>
                    <td className="px-4 py-3 max-w-xs truncate">{r.purpose}</td>
                    <td className="px-4 py-3 text-muted-foreground">{r.vendorName ?? "-"}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(r.amount)}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{r.requestedByName ?? "-"}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(r.createdAt?.toString())}</td>
                    <td className="px-4 py-3">
                      <Link href={`/budget-requests/${r.id}`}>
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
