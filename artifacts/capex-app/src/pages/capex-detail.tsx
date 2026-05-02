import { useRoute, Link } from "wouter";
import { useGetCapexItem, useGetCapexBudgetSummary, useGetCapexItemChildren, useListPurchaseOrders, useListBudgetRequests, useListForecasts, useListAttachments } from "@workspace/api-client-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { formatCurrency, formatCompactCurrency, formatPercent, formatDate } from "@/lib/format";
import { ArrowLeft, Plus, ExternalLink, Package, Trash2, Tag, MapPin, Hash, DollarSign, CheckCircle2, FileText } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface PoAsset {
  id: number; capexId: number; poId: number | null; budgetRequestId: number | null;
  assetNumber: string; description: string;
  serialNumber: string | null; assetTag: string | null; location: string | null;
  unitCost: number | null; condition: string; receivedAt: string | null; notes: string | null;
  createdAt: string;
}

const assetSchema = z.object({
  assetNumber: z.string().min(1, "Required"),
  description: z.string().min(1, "Required"),
  serialNumber: z.string().optional(),
  assetTag: z.string().optional(),
  location: z.string().optional(),
  unitCost: z.number().optional(),
  condition: z.enum(["new", "good", "fair", "poor"]).default("new"),
  notes: z.string().optional(),
});
type AssetFormValues = z.infer<typeof assetSchema>;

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
  const { toast } = useToast();
  const [assetOpen, setAssetOpen] = useState(false);

  const { data: assets, refetch: refetchAssets } = useQuery<PoAsset[]>({
    queryKey: ["po-assets", "capex", id],
    queryFn: () => fetch(`${BASE}/api/po-assets?capexId=${id}`).then((r) => r.json()),
    enabled: !!id,
  });

  const addAsset = useMutation({
    mutationFn: (data: AssetFormValues & { capexId: number }) =>
      fetch(`${BASE}/api/po-assets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then((r) => r.json()),
    onSuccess: () => { refetchAssets(); toast({ title: "Asset registered" }); setAssetOpen(false); assetForm.reset(); },
    onError: () => toast({ title: "Failed to add asset", variant: "destructive" }),
  });

  const deleteAsset = useMutation({
    mutationFn: (assetId: number) => fetch(`${BASE}/api/po-assets/${assetId}`, { method: "DELETE" }),
    onSuccess: () => { refetchAssets(); toast({ title: "Asset removed" }); },
  });

  const assetForm = useForm<AssetFormValues>({
    resolver: zodResolver(assetSchema),
    defaultValues: { condition: "new" },
  });

  async function onSubmitAsset(values: AssetFormValues) {
    await addAsset.mutateAsync({ ...values, capexId: id });
  }

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!item) return <div className="p-8 text-muted-foreground">CAPEX item not found</div>;

  const assetCount = assets?.length ?? 0;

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
        <Tabs defaultValue="assets">
          <TabsList>
            <TabsTrigger value="assets">
              Assets <span className="ml-1.5 text-xs bg-muted px-1.5 py-0.5 rounded-full">{assetCount}</span>
            </TabsTrigger>
            <TabsTrigger value="requests">Budget Requests ({budgetRequests?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="pos">Purchase Orders ({pos?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="forecasts">Forecasts ({forecasts?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="children">Sub-lines ({children?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="attachments">Attachments ({attachments?.length ?? 0})</TabsTrigger>
          </TabsList>

          {/* ── Assets Tab (first — assets are registered here before PR) ── */}
          <TabsContent value="assets" className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm">Asset Register</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Asset numbers are assigned to this CAPEX line <strong>before</strong> the PR is raised.
                      Once assets are received against a PO, the PO is linked automatically.
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setAssetOpen(true)} className="gap-1.5 shrink-0">
                    <Plus className="w-3.5 h-3.5" /> Register Asset
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {!assets || assets.length === 0 ? (
                  <div className="text-center py-16 text-sm text-muted-foreground">
                    <Package className="w-10 h-10 mx-auto mb-3 opacity-20" />
                    <p className="font-medium">No assets registered yet</p>
                    <p className="text-xs mt-1 max-w-xs mx-auto">
                      Register asset numbers against this budget line before raising a Purchase Requisition (PR).
                    </p>
                    <Button size="sm" variant="outline" onClick={() => setAssetOpen(true)} className="mt-4 gap-1.5">
                      <Plus className="w-3.5 h-3.5" /> Register First Asset
                    </Button>
                  </div>
                ) : (
                  <>
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40 border-b border-border">
                        <tr>
                          <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Asset #</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Serial / Tag</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Location</th>
                          <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Unit Cost</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Condition</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                          <th className="px-4 py-3 w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {assets.map((a) => (
                          <tr key={a.id} className="hover:bg-muted/20 group">
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{a.assetNumber}</td>
                            <td className="px-4 py-3 max-w-xs">
                              <p className="font-medium truncate">{a.description}</p>
                              {a.notes && <p className="text-xs text-muted-foreground truncate">{a.notes}</p>}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {a.serialNumber && <p className="flex items-center gap-0.5"><Hash className="w-3 h-3" />SN: {a.serialNumber}</p>}
                              {a.assetTag && <p className="flex items-center gap-0.5"><Tag className="w-3 h-3" />{a.assetTag}</p>}
                              {!a.serialNumber && !a.assetTag && "—"}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {a.location ? <span className="flex items-center gap-0.5"><MapPin className="w-3 h-3" />{a.location}</span> : "—"}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs">
                              {a.unitCost ? formatCurrency(a.unitCost) : "—"}
                            </td>
                            <td className="px-4 py-3">
                              <span className={cn("text-xs px-1.5 py-0.5 rounded-full",
                                a.condition === "new" ? "bg-emerald-500/10 text-emerald-600" :
                                a.condition === "good" ? "bg-blue-500/10 text-blue-600" :
                                "bg-amber-500/10 text-amber-600"
                              )}>{a.condition}</span>
                            </td>
                            <td className="px-4 py-3">
                              {a.receivedAt ? (
                                <span className="text-xs text-emerald-500 flex items-center gap-0.5">
                                  <CheckCircle2 className="w-3 h-3" />Received
                                </span>
                              ) : a.poId ? (
                                <span className="text-xs text-blue-500 flex items-center gap-0.5">
                                  <FileText className="w-3 h-3" />On PO
                                </span>
                              ) : (
                                <span className="text-xs text-amber-500">Pre-PR</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <Button
                                size="icon" variant="ghost"
                                className="w-7 h-7 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                                onClick={() => deleteAsset.mutate(a.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="px-4 py-2.5 bg-muted/20 border-t border-border text-xs text-muted-foreground flex items-center justify-between">
                      <span>{assetCount} asset{assetCount !== 1 ? "s" : ""} registered</span>
                      <span>
                        {assets.filter((a) => a.receivedAt).length} received ·{" "}
                        {assets.filter((a) => a.poId && !a.receivedAt).length} on PO ·{" "}
                        {assets.filter((a) => !a.poId).length} pre-PR
                      </span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Budget Requests ── */}
          <TabsContent value="requests" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {!budgetRequests || budgetRequests.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No budget requests yet — <Link href="/budget-requests/new" className="text-primary underline">create one</Link></div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">PR#</th>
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
                          <td className="px-4 py-3 font-mono text-xs text-primary">{(br as any).prNumber ?? "—"}</td>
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

          {/* ── Purchase Orders ── */}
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

          {/* ── Forecasts ── */}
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

          {/* ── Sub-lines ── */}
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

          {/* ── Attachments ── */}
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

      {/* Register Asset Dialog */}
      <Dialog open={assetOpen} onOpenChange={setAssetOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register Asset — {item.capexCode}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground -mt-1">
            Assign an asset number to this CAPEX budget line. You can raise a PR referencing these asset numbers afterwards.
          </p>
          <Form {...assetForm}>
            <form onSubmit={assetForm.handleSubmit(onSubmitAsset)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <FormField control={assetForm.control} name="assetNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Asset Number *</FormLabel>
                    <FormControl><Input placeholder="AST-2026-0006" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={assetForm.control} name="assetTag" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Asset Tag</FormLabel>
                    <FormControl><Input placeholder="TAG-006" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={assetForm.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Description *</FormLabel>
                  <FormControl><Input placeholder="e.g. Dell PowerEdge R750 Server" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-3">
                <FormField control={assetForm.control} name="serialNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Serial Number</FormLabel>
                    <FormControl><Input placeholder="SN-..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={assetForm.control} name="condition" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Condition</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="new">New</SelectItem>
                        <SelectItem value="good">Good</SelectItem>
                        <SelectItem value="fair">Fair</SelectItem>
                        <SelectItem value="poor">Poor</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField control={assetForm.control} name="location" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Location</FormLabel>
                    <FormControl><Input placeholder="Data Center – Rack A1" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={assetForm.control} name="unitCost" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unit Cost ($)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01"
                        {...field}
                        onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : undefined)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={assetForm.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl><Textarea rows={2} placeholder="Any additional notes..." {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAssetOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={addAsset.isPending}>Register Asset</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
