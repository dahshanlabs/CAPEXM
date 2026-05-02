import { useRoute, Link } from "wouter";
import { useGetCapexItem, useGetCapexBudgetSummary, useGetCapexItemChildren, useListPurchaseOrders, useListBudgetRequests, useListForecasts, useListAttachments } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { formatCurrency, formatCompactCurrency, formatPercent, formatDate } from "@/lib/format";
import { ArrowLeft, Plus, ExternalLink } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function CapexDetail() {
  const [, params] = useRoute("/capex/:id");
  const id = Number(params?.id);
  const { data: item, isLoading } = useGetCapexItem(id, { query: { enabled: !!id } });
  const { data: summary } = useGetCapexBudgetSummary(id, { query: { enabled: !!id } });
  const { data: children } = useGetCapexItemChildren(id, { query: { enabled: !!id } });
  const { data: pos } = useListPurchaseOrders({ capexId: id });
  const { data: budgetRequests } = useListBudgetRequests({ capexId: id });
  const { data: forecasts } = useListForecasts({ capexId: id });
  const { data: attachments } = useListAttachments({ entityType: "capex_item", entityId: id });

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!item) return <div className="p-8 text-muted-foreground">CAPEX item not found</div>;

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title={item.capexCode}
        subtitle={item.description}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/capex"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>
            <Link href="/budget-requests/new"><Button size="sm" className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Budget Request</Button></Link>
          </div>
        }
      />

      <div className="p-8 space-y-6">
        {/* Budget Summary */}
        {summary && (
          <div className="grid grid-cols-4 gap-4">
            <Card><CardContent className="p-4 space-y-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Approved Budget</p>
              <p className="text-xl font-bold font-mono">{formatCompactCurrency(summary.approvedBudget)}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4 space-y-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Effective (w/ realloc)</p>
              <p className="text-xl font-bold font-mono">{formatCompactCurrency(summary.effectiveBudget)}</p>
              {(summary.reallocatedIn > 0 || summary.reallocatedOut > 0) && (
                <p className="text-xs text-muted-foreground">
                  +{formatCompactCurrency(summary.reallocatedIn)} / -{formatCompactCurrency(summary.reallocatedOut)}
                </p>
              )}
            </CardContent></Card>
            <Card><CardContent className="p-4 space-y-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Committed POs</p>
              <p className="text-xl font-bold font-mono">{formatCompactCurrency(summary.committedPOs)}</p>
              <p className="text-xs text-muted-foreground">Remaining: {formatCompactCurrency(summary.remainingVsCommitted)}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4 space-y-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Paid</p>
              <p className="text-xl font-bold font-mono">{formatCompactCurrency(summary.paidAmount)}</p>
              <p className="text-xs text-muted-foreground">Remaining: {formatCompactCurrency(summary.remainingVsPaid)}</p>
            </CardContent></Card>
          </div>
        )}

        {summary && (
          <Card>
            <CardContent className="p-4">
              <div className="flex justify-between text-sm mb-2">
                <span>Budget Utilization</span>
                <span className="text-muted-foreground">{formatPercent(summary.utilizationPercent)}</span>
              </div>
              <BudgetBar committed={summary.committedPOs} paid={summary.paidAmount} total={summary.effectiveBudget || 1} showLabels />
            </CardContent>
          </Card>
        )}

        {/* Tabs */}
        <Tabs defaultValue="pos">
          <TabsList>
            <TabsTrigger value="pos">Purchase Orders ({pos?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="requests">Budget Requests ({budgetRequests?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="forecasts">Forecasts ({forecasts?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="children">Sub-lines ({children?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="attachments">Attachments ({attachments?.length ?? 0})</TabsTrigger>
          </TabsList>

          <TabsContent value="pos" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {!pos || pos.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No POs yet — <Link href="/purchase-orders/new" className="text-primary underline">create one</Link></div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">PO #</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Vendor</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Amount</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Date</th>
                        <th className="px-4 py-3 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pos.map((po) => (
                        <tr key={po.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-mono text-xs">{po.poNumber}</td>
                          <td className="px-4 py-3">{po.vendorName}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(po.amount)}</td>
                          <td className="px-4 py-3"><StatusBadge status={po.status} /></td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(po.poDate)}</td>
                          <td className="px-4 py-3">
                            <Link href={`/purchase-orders/${po.id}`}>
                              <Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="requests" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {!budgetRequests || budgetRequests.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No budget requests yet — <Link href="/budget-requests/new" className="text-primary underline">create one</Link></div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Purpose</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Vendor</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Amount</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                        <th className="px-4 py-3 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {budgetRequests.map((br) => (
                        <tr key={br.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 max-w-xs truncate">{br.purpose}</td>
                          <td className="px-4 py-3 text-muted-foreground">{br.vendorName ?? "-"}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(br.amount)}</td>
                          <td className="px-4 py-3"><StatusBadge status={br.status} /></td>
                          <td className="px-4 py-3">
                            <Link href={`/budget-requests/${br.id}`}>
                              <Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="forecasts" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {!forecasts || forecasts.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No forecasts yet — <Link href="/forecasts/new" className="text-primary underline">submit one</Link></div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Year / Quarter</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 1</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 2</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 3</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Total</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {forecasts.map((f) => (
                        <tr key={f.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3">FY{f.year} Q{f.quarter}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month1)}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month2)}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month3)}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatCurrency(f.totalForecast)}</td>
                          <td className="px-4 py-3"><StatusBadge status={f.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="children" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {!children || children.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No sub-lines</div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Code</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Budget</th>
                        <th className="px-4 py-3 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {children.map((c) => (
                        <tr key={c.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-mono text-xs">{c.capexCode}</td>
                          <td className="px-4 py-3">{c.description}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.approvedBudget)}</td>
                          <td className="px-4 py-3">
                            <Link href={`/capex/${c.id}`}>
                              <Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="attachments" className="mt-4">
            <Card>
              <CardContent className="p-4">
                {!attachments || attachments.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No attachments</div>
                ) : (
                  <div className="space-y-2">
                    {attachments.map((a) => (
                      <div key={a.id} className="flex items-center gap-3 p-3 border border-border rounded-md">
                        <div className="flex-1">
                          <p className="text-sm font-medium">{a.originalName}</p>
                          <p className="text-xs text-muted-foreground">{a.uploadedByName} · {formatDate(a.createdAt?.toString())}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
