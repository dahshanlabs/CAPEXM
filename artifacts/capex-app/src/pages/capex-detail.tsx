import { useRoute, Link } from "wouter";
import {
  useGetCapexItem, useGetCapexBudgetSummary, useGetCapexItemChildren,
  useListPurchaseOrders, useListBudgetRequests, useListForecasts, useListAttachments, useListUsers,
  useCreateCapexItem, useUpdateCapexItem,
  getGetCapexItemChildrenQueryKey,
} from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { formatCurrency, formatCompactCurrency, formatPercent, formatDate } from "@/lib/format";
import {
  ArrowLeft, Plus, ExternalLink, Package, Trash2, Tag, MapPin, Hash, DollarSign,
  CheckCircle2, FileText, ClipboardList, AlertTriangle, Upload, Download, Pencil,
  CheckCheck, Clock, Send,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState, useRef, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useActiveUser } from "@/context/user-context";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const THRESHOLD = 500_000;

// ── Types ──────────────────────────────────────────────────────────────────────

interface PoAsset {
  id: number; capexId: number; poId: number | null; budgetRequestId: number | null;
  assetNumber: string; description: string; serialNumber: string | null;
  assetTag: string | null; location: string | null; unitCost: number | null;
  condition: string; receivedAt: string | null; notes: string | null; createdAt: string;
}

interface CostCenter { id: number; code: string; name: string; }

interface AssetRequestItem {
  id: number; requestId: number; lineNumber: number; assetDescription: string;
  capexCode: string | null; projectId: string | null; assetValue: number | null;
  assetNumber: string | null; costCenter: string | null; classType: string | null; notes: string | null;
}

interface AssetRequest {
  id: number; requestNumber: string; capexId: number; status: string;
  orderNumber: string | null; totalValue: number; requiresOrderNumber: boolean;
  submittedByName: string | null; approvedByName: string | null;
  capexCode: string; capexDescription: string; cerOriginalName: string | null;
  notes: string | null; createdAt: string;
  items?: AssetRequestItem[];
}

// ── Sub-schemas ────────────────────────────────────────────────────────────────

const childCapexSchema = z.object({
  capexCode: z.string().min(1, "Required"),
  description: z.string().min(1, "Required"),
  approvedBudget: z.number().nonnegative("Must be ≥ 0"),
  category: z.string().optional(),
  grDate: z.string().optional(),
});
type ChildCapexFormValues = z.infer<typeof childCapexSchema>;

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

// New row in asset-request inline table
interface DraftRow {
  assetDescription: string;
  assetValue: string;
  costCenter: string;
  classType: string;
}

// ── Status helpers ─────────────────────────────────────────────────────────────

const REQUEST_STATUS_LABELS: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", approved: "Approved", assets_issued: "Assets Issued",
};
const REQUEST_STATUS_COLORS: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-blue-500/10 text-blue-600",
  approved: "bg-emerald-500/10 text-emerald-600",
  assets_issued: "bg-purple-500/10 text-purple-600",
};

// Quarter months helper for forecast tab
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function quarterMonths(q: number): [string, string, string] {
  const b = (q - 1) * 3;
  return [MONTH_NAMES[b], MONTH_NAMES[b + 1], MONTH_NAMES[b + 2]];
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function CapexDetail() {
  const [, params] = useRoute("/capex/:id");
  const id = Number(params?.id);
  const { activeUser, isDepartment, isFinance, isBudgetController } = useActiveUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ── API queries ──
  const { data: item, isLoading } = useGetCapexItem(id, { query: { enabled: !!id } });
  const { data: summary } = useGetCapexBudgetSummary(id, { query: { enabled: !!id && !isDepartment } });
  const { data: children } = useGetCapexItemChildren(id, { query: { enabled: !!id && !isDepartment } });
  const { data: pos } = useListPurchaseOrders({ capexId: id });
  const { data: budgetRequests } = useListBudgetRequests({ capexId: id });
  const { data: forecasts } = useListForecasts({ capexId: id });
  const { data: attachments } = useListAttachments({ entityType: "capex_item", entityId: id });
  const { data: users } = useListUsers();

  const { data: assets, refetch: refetchAssets } = useQuery<PoAsset[]>({
    queryKey: ["po-assets", "capex", id],
    queryFn: () => fetch(`${BASE}/api/po-assets?capexId=${id}`).then((r) => r.json()),
    enabled: !!id,
  });

  const { data: costCenters } = useQuery<CostCenter[]>({
    queryKey: ["cost-centers"],
    queryFn: () => fetch(`${BASE}/api/cost-centers`).then((r) => r.json()),
  });

  const { data: assetRequests, refetch: refetchAssetRequests } = useQuery<AssetRequest[]>({
    queryKey: ["asset-requests", "capex", id],
    queryFn: () => fetch(`${BASE}/api/asset-requests?capexId=${id}`).then((r) => r.json()),
    enabled: !!id,
  });

  // ── Child CAPEX form ──
  const createChild = useCreateCapexItem();
  const childForm = useForm<ChildCapexFormValues>({
    resolver: zodResolver(childCapexSchema),
    defaultValues: { approvedBudget: 0 },
  });
  const [childOpen, setChildOpen] = useState(false);

  async function onSubmitChild(values: ChildCapexFormValues) {
    await createChild.mutateAsync({
      data: {
        ...values,
        parentCapexId: id,
        projectId: item?.projectId ?? 0,
        costCenterCode: item?.costCenterCode ?? undefined,
        year: item?.year ?? new Date().getFullYear(),
      },
    });
    await queryClient.invalidateQueries({ queryKey: getGetCapexItemChildrenQueryKey(id) });
    toast({ title: "Sub-line created" });
    setChildOpen(false);
    childForm.reset({ approvedBudget: 0 });
  }

  // ── Local state ──
  const [assetOpen, setAssetOpen] = useState(false);
  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const [viewRequestId, setViewRequestId] = useState<number | null>(null);
  const [draftRows, setDraftRows] = useState<DraftRow[]>([
    { assetDescription: "", assetValue: "", costCenter: "", classType: "" },
  ]);
  const [requestNotes, setRequestNotes] = useState("");
  const [submittedById, setSubmittedById] = useState<number | null>(activeUser?.id ?? null);
  const cerInputRef = useRef<HTMLInputElement>(null);

  // ── Asset register mutations ──
  const addAsset = useMutation({
    mutationFn: (data: AssetFormValues & { capexId: number }) =>
      fetch(`${BASE}/api/po-assets`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then((r) => r.json()),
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

  // ── Asset Request mutations ──
  const createRequest = useMutation({
    mutationFn: (body: object) =>
      fetch(`${BASE}/api/asset-requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()),
    onSuccess: () => { refetchAssetRequests(); setNewRequestOpen(false); setDraftRows([{ assetDescription: "", assetValue: "", costCenter: "", classType: "" }]); setRequestNotes(""); toast({ title: "Asset number request created" }); },
    onError: () => toast({ title: "Failed to create request", variant: "destructive" }),
  });

  const updateRequestStatus = useMutation({
    mutationFn: ({ reqId, status, orderNumber }: { reqId: number; status: string; orderNumber?: string }) =>
      fetch(`${BASE}/api/asset-requests/${reqId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, orderNumber }) }).then((r) => r.json()),
    onSuccess: () => { refetchAssetRequests(); toast({ title: "Status updated" }); },
  });

  const updateItem = useMutation({
    mutationFn: ({ reqId, itemId, assetNumber }: { reqId: number; itemId: number; assetNumber: string }) =>
      fetch(`${BASE}/api/asset-requests/${reqId}/items/${itemId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetNumber }) }).then((r) => r.json()),
    onSuccess: () => { refetchAssetRequests(); toast({ title: "Asset number saved" }); },
  });

  // ── Draft row helpers ──
  function addDraftRow() {
    setDraftRows((r) => [...r, { assetDescription: "", assetValue: "", costCenter: "", classType: "" }]);
  }
  function removeDraftRow(i: number) {
    setDraftRows((r) => r.filter((_, j) => j !== i));
  }
  function updateDraftRow<K extends keyof DraftRow>(i: number, key: K, val: string) {
    setDraftRows((rows) => rows.map((r, j) => j === i ? { ...r, [key]: val } : r));
  }

  const draftTotal = draftRows.reduce((s, r) => s + (Number(r.assetValue) || 0), 0);
  const draftExceedsThreshold = draftTotal > THRESHOLD;

  async function onSubmitRequest() {
    const validRows = draftRows.filter((r) => r.assetDescription.trim());
    if (validRows.length === 0) return toast({ title: "Add at least one asset row", variant: "destructive" });
    await createRequest.mutateAsync({
      capexId: id,
      submittedById: submittedById ?? activeUser?.id ?? null,
      notes: requestNotes || null,
      items: validRows.map((r) => ({
        assetDescription: r.assetDescription,
        capexCode: item?.capexCode ?? null,
        projectId: item?.projectId ? String(item.projectId) : null,
        assetValue: r.assetValue ? Number(r.assetValue) : null,
        costCenter: r.costCenter || null,
        classType: r.classType || null,
      })),
    });
  }

  // ── View single request with items ──
  const { data: viewRequest } = useQuery<AssetRequest & { items: AssetRequestItem[] }>({
    queryKey: ["asset-request", viewRequestId],
    queryFn: () => fetch(`${BASE}/api/asset-requests/${viewRequestId}`).then((r) => r.json()),
    enabled: viewRequestId !== null,
  });

  const [editingAssetNum, setEditingAssetNum] = useState<{ itemId: number; val: string } | null>(null);
  const [orderNumberInput, setOrderNumberInput] = useState("");

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!item) return <div className="p-8 text-muted-foreground">CAPEX item not found</div>;

  const assetCount = assets?.length ?? 0;
  const requestCount = assetRequests?.length ?? 0;

  // ── Department-only view ──
  if (isDepartment) {
    return (
      <div className="flex-1 overflow-y-auto">
        <PageHeader
          title={item.description}
          subtitle="Budget line — asset number request"
          actions={
            <Link href="/capex"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>
          }
        />
        <div className="p-8 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Asset Number Requests</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Submit a request to finance for asset numbers before raising a PR</p>
            </div>
            <Button size="sm" className="gap-1.5" onClick={() => setNewRequestOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> New Asset Request
            </Button>
          </div>
          <AssetRequestList
            requests={assetRequests ?? []}
            onView={(rid) => setViewRequestId(rid)}
            isFinance={false}
          />
        </div>
        <NewRequestDialog
          open={newRequestOpen}
          onOpenChange={setNewRequestOpen}
          capexCode={item.capexCode}
          projectId={item.projectId ? String(item.projectId) : null}
          draftRows={draftRows}
          draftTotal={draftTotal}
          draftExceedsThreshold={draftExceedsThreshold}
          addDraftRow={addDraftRow}
          removeDraftRow={removeDraftRow}
          updateDraftRow={updateDraftRow}
          costCenters={costCenters ?? []}
          users={users ?? []}
          submittedById={submittedById}
          setSubmittedById={setSubmittedById}
          requestNotes={requestNotes}
          setRequestNotes={setRequestNotes}
          onSubmit={onSubmitRequest}
          isPending={createRequest.isPending}
        />
        <ViewRequestDialog
          open={viewRequestId !== null}
          onOpenChange={(v) => { if (!v) setViewRequestId(null); }}
          request={viewRequest}
          isFinance={isFinance}
          editingAssetNum={editingAssetNum}
          setEditingAssetNum={setEditingAssetNum}
          onSaveAssetNum={(itemId, val) => viewRequest && updateItem.mutate({ reqId: viewRequest.id, itemId, assetNumber: val })}
          onUpdateStatus={(status, orderNum) => viewRequest && updateRequestStatus.mutate({ reqId: viewRequest.id, status, orderNumber: orderNum })}
          orderNumberInput={orderNumberInput}
          setOrderNumberInput={setOrderNumberInput}
          cerInputRef={cerInputRef}
          requestId={viewRequestId}
        />
      </div>
    );
  }

  // ── Full view (budget_controller / owner / finance) ──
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
                <p className="text-xs text-muted-foreground">+{formatCompactCurrency(summary.reallocatedIn)} / -{formatCompactCurrency(summary.reallocatedOut)}</p>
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
        <Tabs defaultValue="asset-requests">
          <TabsList className="flex-wrap h-auto gap-1">
            <TabsTrigger value="asset-requests" className="gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" />
              Asset Requests
              <span className="ml-1 text-xs bg-muted px-1.5 py-0.5 rounded-full">{requestCount}</span>
            </TabsTrigger>
            <TabsTrigger value="assets">
              Assets
              <span className="ml-1.5 text-xs bg-muted px-1.5 py-0.5 rounded-full">{assetCount}</span>
            </TabsTrigger>
            <TabsTrigger value="requests">Budget Requests ({budgetRequests?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="pos">Purchase Orders ({pos?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="forecasts">Forecasts ({forecasts?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="children">Sub-lines ({children?.length ?? 0})</TabsTrigger>
            <TabsTrigger value="attachments">Attachments ({attachments?.length ?? 0})</TabsTrigger>
          </TabsList>

          {/* ── Asset Number Requests Tab ── */}
          <TabsContent value="asset-requests" className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Asset Number Requests</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Request asset numbers from finance before raising a PR.
                  Once assets are issued, they can be linked to a Purchase Requisition.
                </p>
              </div>
              <Button size="sm" className="gap-1.5 shrink-0" onClick={() => setNewRequestOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> New Request
              </Button>
            </div>
            <AssetRequestList
              requests={assetRequests ?? []}
              onView={(rid) => setViewRequestId(rid)}
              isFinance={isFinance}
              onUpdateStatus={(reqId, status) => updateRequestStatus.mutate({ reqId, status })}
            />
          </TabsContent>

          {/* ── Assets Register Tab ── */}
          <TabsContent value="assets" className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm">Asset Register</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Assets here are registered against this CAPEX line. Use <em>Asset Requests</em> to request asset numbers from finance.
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
                    <p className="text-xs mt-1">Register asset numbers after they are issued by finance.</p>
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
                            <td className="px-4 py-3 text-right font-mono text-xs">{a.unitCost ? formatCurrency(a.unitCost) : "—"}</td>
                            <td className="px-4 py-3">
                              <span className={cn("text-xs px-1.5 py-0.5 rounded-full",
                                a.condition === "new" ? "bg-emerald-500/10 text-emerald-600" :
                                a.condition === "good" ? "bg-blue-500/10 text-blue-600" : "bg-amber-500/10 text-amber-600"
                              )}>{a.condition}</span>
                            </td>
                            <td className="px-4 py-3">
                              {a.receivedAt ? (
                                <span className="text-xs text-emerald-500 flex items-center gap-0.5"><CheckCircle2 className="w-3 h-3" />Received</span>
                              ) : a.poId ? (
                                <span className="text-xs text-blue-500 flex items-center gap-0.5"><FileText className="w-3 h-3" />On PO</span>
                              ) : (
                                <span className="text-xs text-amber-500">Pre-PR</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <Button size="icon" variant="ghost" className="w-7 h-7 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive" onClick={() => deleteAsset.mutate(a.id)}>
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="px-4 py-2.5 bg-muted/20 border-t border-border text-xs text-muted-foreground flex justify-between">
                      <span>{assetCount} asset{assetCount !== 1 ? "s" : ""} registered</span>
                      <span>{assets.filter((a) => a.receivedAt).length} received · {assets.filter((a) => a.poId && !a.receivedAt).length} on PO · {assets.filter((a) => !a.poId).length} pre-PR</span>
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
                          <td className="px-4 py-3"><Link href={`/budget-requests/${br.id}`}><Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button></Link></td>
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
                  <div className="text-center py-8 text-sm text-muted-foreground">No POs yet</div>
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
                          <td className="px-4 py-3"><Link href={`/purchase-orders/${po.id}`}><Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button></Link></td>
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
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">M1</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">M2</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">M3</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Total</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {forecasts.map((f) => {
                        const [m1, m2, m3] = quarterMonths(f.quarter);
                        return (
                          <tr key={f.id} className="hover:bg-muted/30">
                            <td className="px-4 py-3">FY{f.year} Q{f.quarter} <span className="text-muted-foreground text-xs">({m1}/{m2}/{m3})</span></td>
                            <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month1)}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month2)}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month3)}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatCurrency(f.totalForecast)}</td>
                            <td className="px-4 py-3"><StatusBadge status={f.status} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Sub-lines ── */}
          <TabsContent value="children" className="mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
                <CardTitle className="text-sm">Child CAPEX Lines</CardTitle>
                {(isFinance || isBudgetController) && (
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setChildOpen(true)}>
                    <Plus className="w-3.5 h-3.5" /> Add Sub-line
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                {!children || children.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No sub-lines yet</div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Code</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Budget</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Spent</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">GR Date</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Category</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                        <th className="px-4 py-3 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {children.map((c) => (
                        <tr key={c.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-mono text-xs">{c.capexCode}</td>
                          <td className="px-4 py-3 max-w-xs truncate">{c.description}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.approvedBudget)}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.paidAmount ?? 0)}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{c.grDate ? formatDate(c.grDate) : "—"}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground capitalize">{c.category ?? "—"}</td>
                          <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                          <td className="px-4 py-3"><Link href={`/capex/${c.id}`}><Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button></Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>

            {/* Create child CAPEX dialog */}
            <Dialog open={childOpen} onOpenChange={setChildOpen}>
              <DialogContent className="max-w-lg">
                <DialogHeader><DialogTitle>Add Sub-line CAPEX</DialogTitle></DialogHeader>
                <Form {...childForm}>
                  <form onSubmit={childForm.handleSubmit(onSubmitChild)} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={childForm.control} name="capexCode" render={({ field }) => (
                        <FormItem>
                          <FormLabel>CAPEX Code</FormLabel>
                          <FormControl><Input placeholder="e.g. CAPEX-2026-042A" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={childForm.control} name="approvedBudget" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Budget ($)</FormLabel>
                          <FormControl><Input type="number" step="0.01" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <FormField control={childForm.control} name="description" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl><Input placeholder="Sub-line description" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={childForm.control} name="category" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Category</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value ?? ""}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="equipment">Equipment</SelectItem>
                              <SelectItem value="software">Software</SelectItem>
                              <SelectItem value="infrastructure">Infrastructure</SelectItem>
                              <SelectItem value="vehicles">Vehicles</SelectItem>
                              <SelectItem value="furniture">Furniture</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={childForm.control} name="grDate" render={({ field }) => (
                        <FormItem>
                          <FormLabel>GR Date</FormLabel>
                          <FormControl><Input type="date" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setChildOpen(false)}>Cancel</Button>
                      <Button type="submit" disabled={createChild.isPending}>
                        {createChild.isPending ? "Creating..." : "Create Sub-line"}
                      </Button>
                    </DialogFooter>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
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

      {/* ── Register Asset Dialog ── */}
      <Dialog open={assetOpen} onOpenChange={setAssetOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register Asset — {item.capexCode}</DialogTitle>
          </DialogHeader>
          <Form {...assetForm}>
            <form onSubmit={assetForm.handleSubmit(onSubmitAsset)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <FormField control={assetForm.control} name="assetNumber" render={({ field }) => (
                  <FormItem><FormLabel>Asset Number *</FormLabel><FormControl><Input placeholder="AST-2026-0006" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={assetForm.control} name="assetTag" render={({ field }) => (
                  <FormItem><FormLabel>Asset Tag</FormLabel><FormControl><Input placeholder="TAG-006" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <FormField control={assetForm.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Description *</FormLabel><FormControl><Input placeholder="e.g. High-shear granulator" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="grid grid-cols-2 gap-3">
                <FormField control={assetForm.control} name="serialNumber" render={({ field }) => (
                  <FormItem><FormLabel>Serial Number</FormLabel><FormControl><Input placeholder="SN-..." {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={assetForm.control} name="condition" render={({ field }) => (
                  <FormItem><FormLabel>Condition</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="new">New</SelectItem>
                        <SelectItem value="good">Good</SelectItem>
                        <SelectItem value="fair">Fair</SelectItem>
                        <SelectItem value="poor">Poor</SelectItem>
                      </SelectContent>
                    </Select><FormMessage />
                  </FormItem>
                )} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField control={assetForm.control} name="location" render={({ field }) => (
                  <FormItem><FormLabel>Location</FormLabel><FormControl><Input placeholder="Building A / Room 101" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={assetForm.control} name="unitCost" render={({ field }) => (
                  <FormItem><FormLabel>Unit Cost ($)</FormLabel>
                    <FormControl><Input type="number" step="0.01" placeholder="0.00" {...field} onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : undefined)} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={assetForm.control} name="notes" render={({ field }) => (
                <FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea rows={2} {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAssetOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={addAsset.isPending}>{addAsset.isPending ? "Saving..." : "Register Asset"}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* ── New Asset Request Dialog ── */}
      <NewRequestDialog
        open={newRequestOpen}
        onOpenChange={setNewRequestOpen}
        capexCode={item.capexCode}
        projectId={item.projectId ? String(item.projectId) : null}
        draftRows={draftRows}
        draftTotal={draftTotal}
        draftExceedsThreshold={draftExceedsThreshold}
        addDraftRow={addDraftRow}
        removeDraftRow={removeDraftRow}
        updateDraftRow={updateDraftRow}
        costCenters={costCenters ?? []}
        users={users ?? []}
        submittedById={submittedById}
        setSubmittedById={setSubmittedById}
        requestNotes={requestNotes}
        setRequestNotes={setRequestNotes}
        onSubmit={onSubmitRequest}
        isPending={createRequest.isPending}
      />

      {/* ── View Request Dialog ── */}
      <ViewRequestDialog
        open={viewRequestId !== null}
        onOpenChange={(v) => { if (!v) setViewRequestId(null); }}
        request={viewRequest}
        isFinance={isFinance}
        editingAssetNum={editingAssetNum}
        setEditingAssetNum={setEditingAssetNum}
        onSaveAssetNum={(itemId, val) => viewRequest && updateItem.mutate({ reqId: viewRequest.id, itemId, assetNumber: val })}
        onUpdateStatus={(status, orderNum) => viewRequest && updateRequestStatus.mutate({ reqId: viewRequest.id, status, orderNumber: orderNum })}
        orderNumberInput={orderNumberInput}
        setOrderNumberInput={setOrderNumberInput}
        cerInputRef={cerInputRef}
        requestId={viewRequestId}
      />
    </div>
  );
}

// ── Asset Request List ─────────────────────────────────────────────────────────

function AssetRequestList({
  requests, onView, isFinance, onUpdateStatus,
}: {
  requests: AssetRequest[];
  onView: (id: number) => void;
  isFinance: boolean;
  onUpdateStatus?: (id: number, status: string) => void;
}) {
  if (requests.length === 0) {
    return (
      <Card>
        <CardContent className="text-center py-16 text-sm text-muted-foreground">
          <ClipboardList className="w-10 h-10 mx-auto mb-3 opacity-20" />
          <p className="font-medium">No asset number requests yet</p>
          <p className="text-xs mt-1">Submit a request to finance to get asset numbers assigned before raising a PR.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 border-b border-border">
          <tr>
            <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Request #</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Date</th>
            <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Items</th>
            <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Total Value</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Submitted By</th>
            <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">CER</th>
            <th className="px-4 py-3 w-10" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {requests.map((r) => (
            <tr key={r.id} className="hover:bg-muted/30">
              <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{r.requestNumber}</td>
              <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(r.createdAt)}</td>
              <td className="px-4 py-3 text-right text-xs">{r.itemCount}</td>
              <td className="px-4 py-3 text-right font-mono text-xs">
                {formatCurrency(r.totalValue)}
                {r.totalValue > THRESHOLD && (
                  <span title="Order# required" className="ml-1 text-amber-500">⚠</span>
                )}
              </td>
              <td className="px-4 py-3">
                <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", REQUEST_STATUS_COLORS[r.status] ?? "bg-muted text-muted-foreground")}>
                  {REQUEST_STATUS_LABELS[r.status] ?? r.status}
                </span>
              </td>
              <td className="px-4 py-3 text-xs text-muted-foreground">{r.submittedByName ?? "—"}</td>
              <td className="px-4 py-3 text-xs">
                {r.cerOriginalName ? (
                  <a href={`${BASE}/api/asset-requests/${r.id}/cer`} target="_blank" rel="noopener noreferrer" className="text-primary underline flex items-center gap-0.5">
                    <Download className="w-3 h-3" />{r.cerOriginalName}
                  </a>
                ) : "—"}
              </td>
              <td className="px-4 py-3">
                <Button variant="ghost" size="icon" className="w-7 h-7" onClick={() => onView(r.id)}>
                  <ExternalLink className="w-3 h-3" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── New Request Dialog ────────────────────────────────────────────────────────

function NewRequestDialog({
  open, onOpenChange, capexCode, projectId,
  draftRows, draftTotal, draftExceedsThreshold,
  addDraftRow, removeDraftRow, updateDraftRow,
  costCenters, users, submittedById, setSubmittedById,
  requestNotes, setRequestNotes, onSubmit, isPending,
}: {
  open: boolean; onOpenChange: (v: boolean) => void;
  capexCode: string; projectId: string | null;
  draftRows: DraftRow[]; draftTotal: number; draftExceedsThreshold: boolean;
  addDraftRow: () => void; removeDraftRow: (i: number) => void;
  updateDraftRow: (i: number, key: keyof DraftRow, val: string) => void;
  costCenters: CostCenter[]; users: any[]; submittedById: number | null;
  setSubmittedById: (v: number | null) => void; requestNotes: string;
  setRequestNotes: (v: string) => void; onSubmit: () => void; isPending: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Asset Number Request — {capexCode}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-1">
          List each asset below. Finance will assign asset numbers and return the completed form.
        </p>

        {draftExceedsThreshold && (
          <div className="flex items-center gap-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-sm text-amber-700">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Total exceeds $500,000 — Finance will require an <strong>Order Number</strong> before approving.</span>
          </div>
        )}

        {/* Inline table matching email format */}
        <div className="border border-border rounded-lg overflow-x-auto">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-muted/40 border-b border-border">
              <tr>
                <th className="text-center px-3 py-2.5 text-xs font-medium text-muted-foreground w-8">#</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground">Asset Description *</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-28">CAPEX Code</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-24">Project ID</th>
                <th className="text-right px-3 py-2.5 text-xs font-medium text-muted-foreground w-32">Asset Value (USD)</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-8 text-center">Asset #</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-36">Cost Center</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-24">Class</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {draftRows.map((row, i) => (
                <tr key={i} className="bg-background">
                  <td className="px-3 py-2 text-center text-xs text-muted-foreground">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    <Input
                      className="h-8 text-xs"
                      placeholder="e.g. High-shear granulator"
                      value={row.assetDescription}
                      onChange={(e) => updateDraftRow(i, "assetDescription", e.target.value)}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input className="h-8 text-xs font-mono bg-muted/30" value={capexCode} readOnly />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input className="h-8 text-xs font-mono bg-muted/30" value={projectId ?? "—"} readOnly />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input
                      className="h-8 text-xs text-right"
                      type="number" step="1000" placeholder="0"
                      value={row.assetValue}
                      onChange={(e) => updateDraftRow(i, "assetValue", e.target.value)}
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <span className="text-xs text-muted-foreground italic">TBD</span>
                  </td>
                  <td className="px-2 py-1.5">
                    <Select value={row.costCenter} onValueChange={(v) => updateDraftRow(i, "costCenter", v)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select CC..." /></SelectTrigger>
                      <SelectContent>
                        {costCenters.map((cc) => (
                          <SelectItem key={cc.id} value={cc.code}>{cc.code} — {cc.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-2 py-1.5">
                    <Select value={row.classType} onValueChange={(v) => updateDraftRow(i, "classType", v)}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select class..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Buildings">Buildings</SelectItem>
                        <SelectItem value="Fixtures & Furniture">Fixtures &amp; Furniture</SelectItem>
                        <SelectItem value="Lab Equipment">Lab Equipment</SelectItem>
                        <SelectItem value="Machinery & Equipment">Machinery &amp; Equipment</SelectItem>
                        <SelectItem value="Tools">Tools</SelectItem>
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-2 py-1.5">
                    {draftRows.length > 1 && (
                      <Button size="icon" variant="ghost" className="w-7 h-7 text-destructive hover:text-destructive" onClick={() => removeDraftRow(i)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-border bg-muted/20">
              <tr>
                <td colSpan={4} className="px-3 py-2">
                  <Button size="sm" variant="outline" onClick={addDraftRow} className="gap-1.5 h-7 text-xs">
                    <Plus className="w-3 h-3" /> Add Row
                  </Button>
                </td>
                <td className="px-3 py-2 text-right font-bold font-mono text-sm">
                  {formatCurrency(draftTotal)}
                </td>
                <td colSpan={4} />
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Submitted by + notes */}
        <div className="grid grid-cols-2 gap-4 mt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Submitted By</label>
            <Select
              value={submittedById ? String(submittedById) : ""}
              onValueChange={(v) => setSubmittedById(Number(v))}
            >
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select user..." /></SelectTrigger>
              <SelectContent>
                {users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name} ({u.role})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Notes (optional)</label>
            <Textarea rows={2} className="text-sm" placeholder="Any context or notes..." value={requestNotes} onChange={(e) => setRequestNotes(e.target.value)} />
          </div>
        </div>

        <DialogFooter className="gap-2 mt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={onSubmit} disabled={isPending} className="gap-1.5">
            <Send className="w-3.5 h-3.5" />
            {isPending ? "Creating..." : "Submit Request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── View Request Dialog ───────────────────────────────────────────────────────

function ViewRequestDialog({
  open, onOpenChange, request, isFinance,
  editingAssetNum, setEditingAssetNum, onSaveAssetNum,
  onUpdateStatus, orderNumberInput, setOrderNumberInput,
  cerInputRef, requestId,
}: {
  open: boolean; onOpenChange: (v: boolean) => void;
  request: (AssetRequest & { items?: AssetRequestItem[] }) | undefined;
  isFinance: boolean;
  editingAssetNum: { itemId: number; val: string } | null;
  setEditingAssetNum: (v: { itemId: number; val: string } | null) => void;
  onSaveAssetNum: (itemId: number, val: string) => void;
  onUpdateStatus: (status: string, orderNum?: string) => void;
  orderNumberInput: string; setOrderNumberInput: (v: string) => void;
  cerInputRef: React.RefObject<HTMLInputElement>; requestId: number | null;
}) {
  const { toast } = useToast();
  const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

  async function uploadCer(file: File) {
    if (!requestId) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${BASE}/api/asset-requests/${requestId}/cer`, { method: "POST", body: fd });
    if (res.ok) toast({ title: "CER uploaded" });
    else toast({ title: "Upload failed", variant: "destructive" });
  }

  if (!request) return null;

  const canApprove = isFinance && request.status === "submitted";
  const canIssue = isFinance && request.status === "approved";
  const needsOrder = request.totalValue > THRESHOLD && !request.orderNumber;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <DialogTitle>{request.requestNumber}</DialogTitle>
              <p className="text-xs text-muted-foreground mt-0.5">{request.capexCode} — {request.capexDescription}</p>
            </div>
            <span className={cn("text-xs px-2 py-1 rounded-full font-medium shrink-0", REQUEST_STATUS_COLORS[request.status] ?? "bg-muted text-muted-foreground")}>
              {REQUEST_STATUS_LABELS[request.status] ?? request.status}
            </span>
          </div>
        </DialogHeader>

        {/* Meta row */}
        <div className="grid grid-cols-4 gap-3 text-xs">
          <div><p className="text-muted-foreground">Submitted by</p><p className="font-medium">{request.submittedByName ?? "—"}</p></div>
          <div><p className="text-muted-foreground">Total value</p><p className="font-mono font-bold">{formatCurrency(request.totalValue)}</p></div>
          <div>
            <p className="text-muted-foreground">Order #</p>
            {request.orderNumber
              ? <p className="font-mono font-medium text-primary">{request.orderNumber}</p>
              : request.totalValue > THRESHOLD
              ? <p className="text-amber-500 font-medium flex items-center gap-0.5"><AlertTriangle className="w-3 h-3" /> Required</p>
              : <p className="text-muted-foreground">N/A</p>
            }
          </div>
          <div>
            <p className="text-muted-foreground">CER</p>
            {request.cerOriginalName ? (
              <a href={`${BASE}/api/asset-requests/${request.id}/cer`} target="_blank" rel="noopener noreferrer" className="text-primary underline flex items-center gap-0.5 font-medium">
                <Download className="w-3 h-3" />{request.cerOriginalName}
              </a>
            ) : (
              <button className="text-primary underline flex items-center gap-0.5" onClick={() => cerInputRef.current?.click()}>
                <Upload className="w-3 h-3" /> Attach CER
              </button>
            )}
            <input ref={cerInputRef} type="file" className="hidden" accept=".pdf,.doc,.docx,.xlsx,.png,.jpg" onChange={(e) => e.target.files?.[0] && uploadCer(e.target.files[0])} />
          </div>
        </div>

        {/* Items table */}
        <div className="border border-border rounded-lg overflow-x-auto mt-1">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-muted/40 border-b border-border">
              <tr>
                <th className="text-center px-3 py-2.5 text-xs font-medium text-muted-foreground w-8">#</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground">Asset Description</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-28">CAPEX ID</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-24">Project ID</th>
                <th className="text-right px-3 py-2.5 text-xs font-medium text-muted-foreground w-32">Asset Value (USD)</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-32">Asset #</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-36">Cost Center</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground w-24">Class</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {request.items?.map((item) => (
                <tr key={item.id} className="hover:bg-muted/20">
                  <td className="px-3 py-2.5 text-center text-xs text-muted-foreground">{item.lineNumber}</td>
                  <td className="px-3 py-2.5">{item.assetDescription}</td>
                  <td className="px-3 py-2.5 font-mono text-xs">{item.capexCode ?? "—"}</td>
                  <td className="px-3 py-2.5 font-mono text-xs">{item.projectId ?? "—"}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs">{item.assetValue ? formatCurrency(item.assetValue) : "—"}</td>
                  <td className="px-3 py-2.5">
                    {isFinance ? (
                      editingAssetNum?.itemId === item.id ? (
                        <div className="flex items-center gap-1">
                          <Input
                            className="h-7 text-xs w-28"
                            value={editingAssetNum.val}
                            onChange={(e) => setEditingAssetNum({ itemId: item.id, val: e.target.value })}
                            autoFocus
                          />
                          <Button size="icon" variant="ghost" className="w-6 h-6 text-emerald-600" onClick={() => { onSaveAssetNum(item.id, editingAssetNum.val); setEditingAssetNum(null); }}>
                            <CheckCheck className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <button
                          className={cn("flex items-center gap-1 text-xs group", item.assetNumber ? "font-mono font-semibold text-primary" : "text-muted-foreground italic")}
                          onClick={() => setEditingAssetNum({ itemId: item.id, val: item.assetNumber ?? "" })}
                        >
                          {item.assetNumber ?? "Click to enter"}
                          <Pencil className="w-2.5 h-2.5 opacity-0 group-hover:opacity-60" />
                        </button>
                      )
                    ) : (
                      <span className={cn("text-xs", item.assetNumber ? "font-mono font-semibold text-primary" : "text-muted-foreground italic")}>
                        {item.assetNumber ?? "Pending"}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{item.costCenter ?? "—"}</td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{item.classType ?? "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-border bg-muted/20">
              <tr>
                <td colSpan={4} className="px-3 py-2 text-xs text-muted-foreground font-medium">Total</td>
                <td className="px-3 py-2 text-right font-bold font-mono text-sm">{formatCurrency(request.totalValue)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>

        {request.notes && (
          <div className="p-3 bg-muted/30 rounded-lg text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Notes: </span>{request.notes}
          </div>
        )}

        {/* Finance actions */}
        {isFinance && (
          <div className="border-t border-border pt-4 flex flex-wrap items-start gap-3">
            {needsOrder && (
              <div className="flex items-center gap-2">
                <Input
                  className="h-8 text-xs w-36"
                  placeholder="Enter Order #..."
                  value={orderNumberInput}
                  onChange={(e) => setOrderNumberInput(e.target.value)}
                />
                <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => onUpdateStatus(request.status, orderNumberInput)}>
                  Save Order #
                </Button>
              </div>
            )}
            {canApprove && (
              <Button size="sm" className="gap-1.5 h-8" onClick={() => onUpdateStatus("approved")}>
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve Request
              </Button>
            )}
            {canIssue && (
              <Button size="sm" className="gap-1.5 h-8 bg-purple-600 hover:bg-purple-700" onClick={() => onUpdateStatus("assets_issued")}>
                <CheckCheck className="w-3.5 h-3.5" /> Mark Assets Issued
              </Button>
            )}
            {request.status === "draft" && (
              <Button size="sm" variant="outline" className="gap-1.5 h-8" onClick={() => onUpdateStatus("submitted")}>
                <Send className="w-3.5 h-3.5" /> Mark as Submitted
              </Button>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
