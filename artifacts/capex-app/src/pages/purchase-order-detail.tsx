import { useRoute, Link } from "wouter";
import {
  useGetPurchaseOrder,
  useUpdatePurchaseOrder,
  useListPaymentRequests,
  useCreatePaymentRequest,
  useListUsers,
  getGetPurchaseOrderQueryKey,
  getListPurchaseOrdersQueryKey,
  getListPaymentRequestsQueryKey,
} from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  ArrowLeft, Plus, Package, Paperclip, ChevronRight, Upload, Trash2,
  FileText, Download, Tag, MapPin, Hash, DollarSign, CheckCircle2,
  LayoutGrid,
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ── Types ──────────────────────────────────────────────────────────────────────

interface PoAsset {
  id: number; capexId: number; poId: number | null;
  assetNumber: string; description: string;
  serialNumber: string | null; assetTag: string | null; location: string | null;
  unitCost: number | null; condition: string; receivedAt: string | null; notes: string | null;
  createdAt: string;
}

interface Attachment {
  id: number; entityType: string; entityId: number; filename: string;
  originalName: string; mimeType: string | null; fileSize: number | null;
  uploadedById: number; uploadedByName: string | null; hasFile: boolean; createdAt: string;
}

// ── Schemas ───────────────────────────────────────────────────────────────────

const paymentSchema = z.object({
  amount: z.number().positive(),
  requestedById: z.number().int().positive("Select user"),
  bankDetails: z.string().optional(),
  notes: z.string().optional(),
});
type PaymentFormValues = z.infer<typeof paymentSchema>;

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

// ── Workflow Step ─────────────────────────────────────────────────────────────

function WorkflowStep({
  label, value, sub, status, icon: Icon, href,
}: {
  label: string; value: string | null; sub?: string | null;
  status: "done" | "active" | "pending";
  icon: React.ComponentType<{ className?: string }>; href?: string;
}) {
  const content = (
    <div className={cn(
      "flex items-center gap-2.5 px-3 py-2.5 rounded-lg border transition-colors flex-1 min-w-0",
      status === "done" && "border-emerald-500/30 bg-emerald-500/5",
      status === "active" && "border-primary/40 bg-primary/5",
      status === "pending" && "border-border bg-muted/20",
      href && value && "hover:border-primary/40 cursor-pointer"
    )}>
      <div className={cn(
        "w-7 h-7 rounded-full flex items-center justify-center shrink-0",
        status === "done" && "bg-emerald-500/15",
        status === "active" && "bg-primary/15",
        status === "pending" && "bg-muted",
      )}>
        {status === "done"
          ? <span className="text-xs font-bold text-emerald-600">✓</span>
          : <Icon className={cn("w-3.5 h-3.5", status === "active" ? "text-primary" : "text-muted-foreground")} />}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">{label}</p>
        <p className={cn("text-xs font-semibold font-mono truncate",
          status === "pending" && "text-muted-foreground",
          status === "done" && "text-emerald-600",
        )}>{value ?? "—"}</p>
        {sub && <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{sub}</p>}
      </div>
    </div>
  );
  if (href && value) return <Link href={href}>{content}</Link>;
  return content;
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function PurchaseOrderDetail() {
  const [, params] = useRoute("/purchase-orders/:id");
  const id = Number(params?.id);
  const { data: po, isLoading } = useGetPurchaseOrder(id, { query: { enabled: !!id } });
  const { data: payments } = useListPaymentRequests({ poId: id });
  const { data: users } = useListUsers();
  const updatePO = useUpdatePurchaseOrder();
  const createPayment = useCreatePaymentRequest();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [assetOpen, setAssetOpen] = useState(false);
  const [newStatus, setNewStatus] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // capexId from PO object (if returned by API)
  const capexId: number | undefined = (po as any)?.capexId;

  // Assets – fetch by capexId (all assets on this budget line)
  const { data: assets, refetch: refetchAssets } = useQuery<PoAsset[]>({
    queryKey: ["po-assets", "capex", capexId],
    queryFn: () => fetch(`${BASE}/api/po-assets?capexId=${capexId}`).then((r) => r.json()),
    enabled: !!capexId,
  });

  // Attachments
  const { data: attachments, refetch: refetchAttachments } = useQuery<Attachment[]>({
    queryKey: ["attachments", "purchase_order", id],
    queryFn: () => fetch(`${BASE}/api/attachments?entityType=purchase_order&entityId=${id}`).then((r) => r.json()),
    enabled: !!id,
  });

  // Add asset – linked to CAPEX line AND this PO
  const addAsset = useMutation({
    mutationFn: (data: AssetFormValues & { capexId: number; poId: number }) =>
      fetch(`${BASE}/api/po-assets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then((r) => r.json()),
    onSuccess: () => { refetchAssets(); toast({ title: "Asset added" }); setAssetOpen(false); assetForm.reset(); },
  });

  const deleteAsset = useMutation({
    mutationFn: (assetId: number) => fetch(`${BASE}/api/po-assets/${assetId}`, { method: "DELETE" }),
    onSuccess: () => { refetchAssets(); toast({ title: "Asset removed" }); },
  });

  const deleteAttachment = useMutation({
    mutationFn: (attId: number) => fetch(`${BASE}/api/attachments/${attId}`, { method: "DELETE" }),
    onSuccess: () => { refetchAttachments(); toast({ title: "Attachment removed" }); },
  });

  const paymentForm = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: po?.amount ?? 0 },
  });

  const assetForm = useForm<AssetFormValues>({
    resolver: zodResolver(assetSchema),
    defaultValues: { condition: "new" },
  });

  async function handleStatusUpdate() {
    if (!newStatus) return;
    await updatePO.mutateAsync({ id, data: { status: newStatus as any } });
    await queryClient.invalidateQueries({ queryKey: getGetPurchaseOrderQueryKey(id) });
    await queryClient.invalidateQueries({ queryKey: getListPurchaseOrdersQueryKey() });
    toast({ title: `PO status updated to ${newStatus}` });
    setNewStatus("");
  }

  async function onSubmitPayment(values: PaymentFormValues) {
    await createPayment.mutateAsync({ data: { ...values, purchaseOrderId: id } });
    await queryClient.invalidateQueries({ queryKey: getListPaymentRequestsQueryKey({ poId: id }) });
    toast({ title: "Payment request created" });
    setPaymentOpen(false);
    paymentForm.reset();
  }

  async function onSubmitAsset(values: AssetFormValues) {
    if (!capexId) { toast({ title: "No CAPEX line linked", variant: "destructive" }); return; }
    await addAsset.mutateAsync({ ...values, capexId, poId: id });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, uploadedById: number) {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("entityType", "purchase_order");
    formData.append("entityId", String(id));
    formData.append("uploadedById", String(uploadedById));
    try {
      const res = await fetch(`${BASE}/api/attachments/upload`, { method: "POST", body: formData });
      if (!res.ok) throw new Error("Upload failed");
      refetchAttachments();
      toast({ title: "File uploaded successfully" });
    } catch {
      toast({ title: "Upload failed", variant: "destructive" });
    }
    e.target.value = "";
  }

  function formatBytes(bytes: number | null) {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function fileIcon(mime: string | null) {
    if (!mime) return <FileText className="w-4 h-4 text-muted-foreground" />;
    if (mime === "application/pdf") return <FileText className="w-4 h-4 text-red-500" />;
    if (mime.startsWith("image/")) return <FileText className="w-4 h-4 text-blue-500" />;
    return <FileText className="w-4 h-4 text-muted-foreground" />;
  }

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!po) return <div className="p-8 text-muted-foreground">Not found</div>;

  const paymentTotal = payments?.reduce((s, p) => s + Number(p.amount), 0) ?? 0;
  const assetCount = assets?.length ?? 0;
  const paymentStatus: "done" | "active" | "pending" = payments?.length
    ? payments.every((p) => p.status === "completed") ? "done" : "active"
    : "pending";

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title={`PO: ${po.poNumber}`}
        subtitle={po.vendorName}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/purchase-orders"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>
            <Button size="sm" onClick={() => setPaymentOpen(true)} className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Payment Request</Button>
          </div>
        }
      />

      <div className="p-8 space-y-6">

        {/* ── 5-Step Procurement Workflow ─────────────────────────────── */}
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm">Procurement Workflow</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center gap-1.5">

              {/* Step 1: CAPEX Code */}
              <WorkflowStep
                label="CAPEX Code"
                value={po.capexCode ?? null}
                status={po.capexCode ? "done" : "pending"}
                icon={LayoutGrid}
                href={capexId ? `/capex/${capexId}` : undefined}
              />
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />

              {/* Step 2: Asset Numbers */}
              <WorkflowStep
                label="Asset Numbers"
                value={assetCount > 0 ? `${assetCount} asset${assetCount !== 1 ? "s" : ""}` : null}
                sub={assetCount > 0 ? "on CAPEX line" : "register on CAPEX line"}
                status={assetCount > 0 ? "done" : "pending"}
                icon={Package}
                href={capexId ? `/capex/${capexId}` : undefined}
              />
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />

              {/* Step 3: PR# (Budget Request) */}
              <WorkflowStep
                label="Purchase Req (PR#)"
                value={po.prNumber ?? null}
                sub={po.budgetRequestId ? "linked" : "no PR linked"}
                status={po.budgetRequestId ? "done" : "pending"}
                icon={Hash}
                href={po.budgetRequestId ? `/budget-requests/${po.budgetRequestId}` : undefined}
              />
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />

              {/* Step 4: PO# (current) */}
              <WorkflowStep
                label="Purchase Order (PO#)"
                value={po.poNumber}
                sub={po.status}
                status="active"
                icon={FileText}
              />
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />

              {/* Step 5: Payment */}
              <WorkflowStep
                label="Payment"
                value={payments?.length ? formatCurrency(paymentTotal) : null}
                sub={payments?.length ? `${payments.length} request${payments.length !== 1 ? "s" : ""}` : null}
                status={paymentStatus}
                icon={DollarSign}
              />
            </div>
          </CardContent>
        </Card>

        {/* ── KPI Row ────────────────────────────────────────────── */}
        <div className="grid grid-cols-4 gap-4">
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Status</p>
            <StatusBadge status={po.status} />
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">PO Amount</p>
            <p className="text-xl font-bold font-mono">{formatCurrency(po.amount)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">CAPEX</p>
            <p className="font-mono text-sm">{po.capexCode ?? "-"}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">PO Date</p>
            <p className="text-sm">{formatDate(po.poDate)}</p>
          </CardContent></Card>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────── */}
        <Tabs defaultValue="details">
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="assets">
              Assets <span className="ml-1.5 text-xs bg-muted px-1.5 py-0.5 rounded-full">{assetCount}</span>
            </TabsTrigger>
            <TabsTrigger value="payments">
              Payments <span className="ml-1.5 text-xs bg-muted px-1.5 py-0.5 rounded-full">{payments?.length ?? 0}</span>
            </TabsTrigger>
            <TabsTrigger value="attachments">
              Attachments <span className="ml-1.5 text-xs bg-muted px-1.5 py-0.5 rounded-full">{attachments?.length ?? 0}</span>
            </TabsTrigger>
          </TabsList>

          {/* Details */}
          <TabsContent value="details" className="space-y-4 mt-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">PO Details</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-xs text-muted-foreground mb-1">Vendor Email</p><p>{po.vendorEmail ?? "-"}</p></div>
                <div><p className="text-xs text-muted-foreground mb-1">Created By</p><p>{po.createdByName ?? "-"}</p></div>
                <div><p className="text-xs text-muted-foreground mb-1">Expected Delivery</p><p>{formatDate(po.expectedDelivery)}</p></div>
                <div><p className="text-xs text-muted-foreground mb-1">Created At</p><p>{formatDate(po.createdAt?.toString())}</p></div>
                {po.prNumber && <div><p className="text-xs text-muted-foreground mb-1">Linked PR#</p><p className="font-mono">{po.prNumber}</p></div>}
                <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Description</p><p>{po.description}</p></div>
                {po.notes && <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Notes</p><p>{po.notes}</p></div>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-sm">Update Status</CardTitle></CardHeader>
              <CardContent className="flex gap-3">
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger className="w-48"><SelectValue placeholder="New status..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="committed">Committed</SelectItem>
                    <SelectItem value="partially_paid">Partially Paid</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={handleStatusUpdate} disabled={!newStatus || updatePO.isPending} size="sm">Update</Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Assets */}
          <TabsContent value="assets" className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm">Asset Register — {po.capexCode ?? "CAPEX Line"}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Assets are registered on the CAPEX budget line. Assets added here are linked to this PO.
                      {capexId && (
                        <Link href={`/capex/${capexId}`}> <span className="text-primary underline">Manage all CAPEX assets →</span></Link>
                      )}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setAssetOpen(true)} className="gap-1.5 h-7 text-xs shrink-0">
                    <Plus className="w-3.5 h-3.5" /> Add Asset
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {!assets || assets.length === 0 ? (
                  <div className="text-center py-12 text-sm text-muted-foreground">
                    <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p>No assets on this CAPEX line yet.</p>
                    <p className="text-xs mt-1">
                      Asset numbers are assigned to a CAPEX line <em>before</em> the PR is raised.{" "}
                      {capexId && <Link href={`/capex/${capexId}`}><span className="text-primary underline">Register assets on the CAPEX line →</span></Link>}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {assets.map((a) => (
                      <div key={a.id} className="px-4 py-3 flex items-start justify-between group hover:bg-muted/20">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                            <Package className="w-4 h-4 text-primary" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-semibold text-primary">{a.assetNumber}</span>
                              {a.assetTag && <span className="text-xs text-muted-foreground flex items-center gap-0.5"><Tag className="w-3 h-3" />{a.assetTag}</span>}
                              <span className={cn("text-xs px-1.5 py-0.5 rounded-full",
                                a.condition === "new" ? "bg-emerald-500/10 text-emerald-600" :
                                a.condition === "good" ? "bg-blue-500/10 text-blue-600" :
                                "bg-amber-500/10 text-amber-600"
                              )}>{a.condition}</span>
                              {a.poId ? (
                                <span className="text-xs text-primary/70 flex items-center gap-0.5"><FileText className="w-3 h-3" />PO linked</span>
                              ) : (
                                <span className="text-xs text-amber-500">No PO yet</span>
                              )}
                              {a.receivedAt && <span className="text-xs text-emerald-500 flex items-center gap-0.5"><CheckCircle2 className="w-3 h-3" />Received</span>}
                            </div>
                            <p className="text-sm mt-0.5">{a.description}</p>
                            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                              {a.serialNumber && <span className="flex items-center gap-0.5"><Hash className="w-3 h-3" />SN: {a.serialNumber}</span>}
                              {a.location && <span className="flex items-center gap-0.5"><MapPin className="w-3 h-3" />{a.location}</span>}
                              {a.unitCost && <span className="flex items-center gap-0.5"><DollarSign className="w-3 h-3" />{formatCurrency(a.unitCost)}</span>}
                            </div>
                          </div>
                        </div>
                        <Button
                          size="icon" variant="ghost"
                          className="w-7 h-7 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive shrink-0"
                          onClick={() => deleteAsset.mutate(a.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Payments */}
          <TabsContent value="payments" className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Payment Requests ({payments?.length ?? 0})</CardTitle>
                  <Button size="sm" variant="outline" onClick={() => setPaymentOpen(true)} className="gap-1.5 h-7 text-xs">
                    <Plus className="w-3.5 h-3.5" /> New Payment
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {!payments || payments.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">No payment requests yet</div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        {["Amount", "Status", "Swift Ref", "Requested By", "Sent At", "Completed At"].map((h) => (
                          <th key={h} className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {payments.map((p) => (
                        <tr key={p.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-mono text-xs font-semibold">{formatCurrency(p.amount)}</td>
                          <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{p.swiftReference ?? "-"}</td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">{p.requestedByName ?? "-"}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(p.sentAt?.toString())}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(p.completedAt?.toString())}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-border bg-muted/20">
                      <tr>
                        <td className="px-4 py-2.5 font-mono text-xs font-bold">{formatCurrency(paymentTotal)}</td>
                        <td colSpan={5} className="px-4 py-2.5 text-xs text-muted-foreground">
                          {formatCurrency(po.amount - paymentTotal)} remaining vs PO value
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Attachments */}
          <TabsContent value="attachments" className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Attached Documents ({attachments?.length ?? 0})</CardTitle>
                  <Button size="sm" variant="outline" className="gap-1.5 h-7 text-xs" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="w-3.5 h-3.5" /> Upload File
                  </Button>
                  <input ref={fileInputRef} type="file" className="hidden"
                    accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.doc,.docx"
                    onChange={(e) => handleFileUpload(e, users?.[0]?.id ?? 1)}
                  />
                </div>
              </CardHeader>
              <CardContent>
                {!attachments || attachments.length === 0 ? (
                  <div className="border-2 border-dashed border-border rounded-lg py-12 text-center cursor-pointer hover:border-primary/40 transition-colors"
                    onClick={() => fileInputRef.current?.click()}>
                    <Paperclip className="w-8 h-8 mx-auto mb-2 text-muted-foreground opacity-40" />
                    <p className="text-sm text-muted-foreground">Click to upload PO copy, delivery notes, or payment receipts</p>
                    <p className="text-xs text-muted-foreground/60 mt-1">PDF, JPG, PNG, Excel, Word · Max 20MB</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {attachments.map((att) => (
                      <div key={att.id} className="flex items-center gap-3 p-3 border border-border rounded-lg hover:bg-muted/20 group">
                        {fileIcon(att.mimeType)}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{att.originalName}</p>
                          <p className="text-xs text-muted-foreground">
                            {att.uploadedByName ?? "Unknown"} · {formatDate(att.createdAt)} {att.fileSize ? `· ${formatBytes(att.fileSize)}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                          {att.hasFile && (
                            <a href={`${BASE}/api/attachments/${att.id}/file`} download={att.originalName}>
                              <Button size="icon" variant="ghost" className="w-7 h-7"><Download className="w-3.5 h-3.5" /></Button>
                            </a>
                          )}
                          <Button size="icon" variant="ghost" className="w-7 h-7 text-destructive hover:text-destructive"
                            onClick={() => deleteAttachment.mutate(att.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    <div className="border border-dashed border-border rounded-lg py-3 text-center cursor-pointer hover:border-primary/40 transition-colors"
                      onClick={() => fileInputRef.current?.click()}>
                      <p className="text-xs text-muted-foreground">+ Upload another file</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Payment Dialog */}
      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Payment Request for {po.poNumber}</DialogTitle></DialogHeader>
          <Form {...paymentForm}>
            <form onSubmit={paymentForm.handleSubmit(onSubmitPayment)} className="space-y-4">
              <FormField control={paymentForm.control} name="amount" render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount ($)</FormLabel>
                  <FormControl><Input type="number" step="0.01" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={paymentForm.control} name="requestedById" render={({ field }) => (
                <FormItem>
                  <FormLabel>Requested By</FormLabel>
                  <Select onValueChange={(v) => field.onChange(Number(v))}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Select user..." /></SelectTrigger></FormControl>
                    <SelectContent>{users?.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={paymentForm.control} name="bankDetails" render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank Details (for SWIFT)</FormLabel>
                  <FormControl><Textarea placeholder="IBAN / SWIFT / bank details..." rows={2} {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={paymentForm.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl><Textarea rows={2} {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPaymentOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createPayment.isPending}>Create Payment Request</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Add Asset Dialog */}
      <Dialog open={assetOpen} onOpenChange={setAssetOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register Asset — {po.capexCode}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground -mt-1">
            This asset will be registered on the CAPEX line and linked to {po.poNumber}.
          </p>
          <Form {...assetForm}>
            <form onSubmit={assetForm.handleSubmit(onSubmitAsset)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <FormField control={assetForm.control} name="assetNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Asset Number *</FormLabel>
                    <FormControl><Input placeholder="AST-2026-0001" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={assetForm.control} name="assetTag" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Asset Tag</FormLabel>
                    <FormControl><Input placeholder="TAG-001" {...field} /></FormControl>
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
                    <FormControl><Input type="number" step="0.01" {...field} onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : undefined)} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={assetForm.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl><Textarea rows={2} {...field} /></FormControl>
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
