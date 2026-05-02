import { useRoute, Link } from "wouter";
import { useGetBudgetRequest, useUpdateBudgetRequest, useListUsers, useGetPurchaseOrder, getGetBudgetRequestQueryKey, getListBudgetRequestsQueryKey } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, CheckCircle, XCircle, ChevronRight, Hash, FileText, DollarSign, Upload, Download, Trash2, Paperclip } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState, useRef } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Attachment {
  id: number; entityType: string; entityId: number; filename: string;
  originalName: string; mimeType: string | null; fileSize: number | null;
  uploadedById: number; uploadedByName: string | null; hasFile: boolean; createdAt: string;
}

function fileIcon(mime: string | null) {
  if (!mime) return <FileText className="w-4 h-4 text-muted-foreground" />;
  if (mime === "application/pdf") return <FileText className="w-4 h-4 text-red-500" />;
  if (mime.startsWith("image/")) return <FileText className="w-4 h-4 text-blue-500" />;
  return <FileText className="w-4 h-4 text-muted-foreground" />;
}

function formatBytes(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function WorkflowStep({
  label, value, status, done,
}: { label: string; value: string | null; status?: string; done: boolean }) {
  return (
    <div className={cn(
      "flex items-center gap-3 px-4 py-3 rounded-lg border flex-1",
      done ? "border-emerald-500/30 bg-emerald-500/5" : "border-border bg-muted/20",
    )}>
      <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
        done ? "bg-emerald-500/15 text-emerald-600" : "bg-muted text-muted-foreground"
      )}>
        {done ? "✓" : "○"}
      </div>
      <div>
        <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
        <p className={cn("text-sm font-semibold font-mono", !done && "text-muted-foreground")}>{value ?? "—"}</p>
        {status && <p className="text-xs text-muted-foreground mt-0.5">{status}</p>}
      </div>
    </div>
  );
}

export default function BudgetRequestDetail() {
  const [, params] = useRoute("/budget-requests/:id");
  const id = Number(params?.id);
  const { data: request, isLoading } = useGetBudgetRequest(id, { query: { enabled: !!id } });
  const { data: users } = useListUsers();
  const updateRequest = useUpdateBudgetRequest();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [approverId, setApproverId] = useState<number | undefined>();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Linked PO (if any)
  const { data: linkedPO } = useGetPurchaseOrder(
    request?.purchaseOrderId ?? 0,
    { query: { enabled: !!request?.purchaseOrderId } }
  );

  // Attachments
  const { data: attachments, refetch: refetchAttachments } = useQuery<Attachment[]>({
    queryKey: ["attachments", "budget_request", id],
    queryFn: () => fetch(`${BASE}/api/attachments?entityType=budget_request&entityId=${id}`).then((r) => r.json()),
    enabled: !!id,
  });

  const deleteAttachment = useMutation({
    mutationFn: (attId: number) => fetch(`${BASE}/api/attachments/${attId}`, { method: "DELETE" }),
    onSuccess: () => { refetchAttachments(); toast({ title: "Attachment removed" }); },
  });

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("entityType", "budget_request");
    formData.append("entityId", String(id));
    formData.append("uploadedById", String(users?.[0]?.id ?? 1));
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

  async function handleApprove() {
    if (!approverId) { toast({ title: "Select an approver", variant: "destructive" }); return; }
    await updateRequest.mutateAsync({ id, data: { status: "approved", approvedById: approverId, workflowStep: "approved" } });
    await queryClient.invalidateQueries({ queryKey: getGetBudgetRequestQueryKey(id) });
    await queryClient.invalidateQueries({ queryKey: getListBudgetRequestsQueryKey() });
    toast({ title: "Request approved" });
  }

  async function handleReject() {
    if (!approverId) { toast({ title: "Select an approver", variant: "destructive" }); return; }
    await updateRequest.mutateAsync({ id, data: { status: "rejected", approvedById: approverId, rejectionReason: rejectReason, workflowStep: "rejected" } });
    await queryClient.invalidateQueries({ queryKey: getGetBudgetRequestQueryKey(id) });
    await queryClient.invalidateQueries({ queryKey: getListBudgetRequestsQueryKey() });
    toast({ title: "Request rejected" });
    setRejectOpen(false);
  }

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!request) return <div className="p-8 text-muted-foreground">Not found</div>;

  const canAction = request.status === "pending";

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title={request.prNumber ? `PR: ${request.prNumber}` : `Budget Request #${request.id}`}
        subtitle={request.purpose}
        actions={
          <Link href="/budget-requests"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>
        }
      />
      <div className="p-8 space-y-6">

        {/* PR Number badge */}
        {request.prNumber && (
          <div className="flex items-center gap-2 p-3 bg-primary/5 border border-primary/20 rounded-lg">
            <Hash className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium">Purchase Requisition Number:</span>
            <span className="font-mono text-sm font-bold text-primary">{request.prNumber}</span>
            <span className="text-xs text-muted-foreground ml-auto">Use this number to reference this request in POs and communications</span>
          </div>
        )}

        {/* Workflow Trail */}
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm">Procurement Workflow</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <WorkflowStep
                label="Budget Request (PR#)"
                value={request.prNumber ?? `BR #${request.id}`}
                status={`${request.status} · ${request.workflowStep}`}
                done={request.status === "approved"}
              />
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
              <WorkflowStep
                label="Purchase Order (PO#)"
                value={linkedPO?.poNumber ?? null}
                status={linkedPO ? linkedPO.status : undefined}
                done={!!linkedPO}
              />
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
              <WorkflowStep
                label="Payment"
                value={linkedPO ? formatCurrency(linkedPO.amount) : null}
                done={linkedPO?.status === "paid"}
              />
            </div>
            {linkedPO && (
              <div className="mt-3">
                <Link href={`/purchase-orders/${linkedPO.id}`}>
                  <Button variant="outline" size="sm" className="gap-1.5 h-7 text-xs">
                    <FileText className="w-3 h-3" /> View PO {linkedPO.poNumber}
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-4">
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Status</p>
            <StatusBadge status={request.status} />
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Workflow Step</p>
            <p className="text-sm font-medium">{request.workflowStep}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Amount</p>
            <p className="text-xl font-bold font-mono">{formatCurrency(request.amount)}</p>
          </CardContent></Card>
        </div>

        <Tabs defaultValue="details">
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="attachments">
              Attachments <span className="ml-1.5 text-xs bg-muted px-1.5 py-0.5 rounded-full">{attachments?.length ?? 0}</span>
            </TabsTrigger>
            {canAction && <TabsTrigger value="actions">Actions</TabsTrigger>}
          </TabsList>

          {/* Details */}
          <TabsContent value="details" className="mt-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Request Details</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 text-sm">
                {request.prNumber && <div><p className="text-xs text-muted-foreground mb-1">PR Number</p><p className="font-mono font-semibold text-primary">{request.prNumber}</p></div>}
                <div><p className="text-xs text-muted-foreground mb-1">CAPEX Code</p><p className="font-mono">{request.capexCode ?? "-"}</p></div>
                <div><p className="text-xs text-muted-foreground mb-1">Requested By</p><p>{request.requestedByName ?? "-"}</p></div>
                <div><p className="text-xs text-muted-foreground mb-1">Vendor</p><p>{request.vendorName ?? "-"}</p></div>
                <div><p className="text-xs text-muted-foreground mb-1">Submitted</p><p>{formatDate(request.createdAt?.toString())}</p></div>
                <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Purpose</p><p>{request.purpose}</p></div>
                {request.notes && <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Notes</p><p>{request.notes}</p></div>}
                {request.rejectionReason && (
                  <div className="col-span-2 p-3 bg-red-500/5 border border-red-500/20 rounded-md">
                    <p className="text-xs text-red-500 mb-1">Rejection Reason</p>
                    <p className="text-sm">{request.rejectionReason}</p>
                  </div>
                )}
                {request.approvedByName && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground mb-1">Actioned By</p>
                    <p>{request.approvedByName} on {formatDate(request.approvedAt?.toString())}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Attachments */}
          <TabsContent value="attachments" className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Supporting Documents ({attachments?.length ?? 0})</CardTitle>
                  <Button size="sm" variant="outline" className="gap-1.5 h-7 text-xs" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="w-3.5 h-3.5" /> Upload
                  </Button>
                  <input ref={fileInputRef} type="file" className="hidden"
                    accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.doc,.docx"
                    onChange={handleFileUpload}
                  />
                </div>
              </CardHeader>
              <CardContent>
                {!attachments || attachments.length === 0 ? (
                  <div className="border-2 border-dashed border-border rounded-lg py-12 text-center cursor-pointer hover:border-primary/40 transition-colors"
                    onClick={() => fileInputRef.current?.click()}>
                    <Paperclip className="w-8 h-8 mx-auto mb-2 text-muted-foreground opacity-40" />
                    <p className="text-sm text-muted-foreground">Upload supporting documents for this budget request</p>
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
                            {att.uploadedByName ?? "Unknown"} · {formatDate(att.createdAt)}{att.fileSize ? ` · ${formatBytes(att.fileSize)}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                          {att.hasFile && (
                            <a href={`${BASE}/api/attachments/${att.id}/file`} download={att.originalName}>
                              <Button size="icon" variant="ghost" className="w-7 h-7">
                                <Download className="w-3.5 h-3.5" />
                              </Button>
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

          {/* Actions */}
          {canAction && (
            <TabsContent value="actions" className="mt-4">
              <Card className="border-primary/30">
                <CardHeader><CardTitle className="text-sm">Approve or Reject</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-2 block">Acting as (Budget Controller)</Label>
                    <Select onValueChange={(v) => setApproverId(Number(v))}>
                      <SelectTrigger className="w-64">
                        <SelectValue placeholder="Select approver..." />
                      </SelectTrigger>
                      <SelectContent>
                        {users?.filter((u) => u.role === "budget_controller").map((u) => (
                          <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-3">
                    <Button onClick={handleApprove} disabled={updateRequest.isPending} className="gap-2">
                      <CheckCircle className="w-4 h-4" /> Approve
                    </Button>
                    <Button variant="destructive" onClick={() => setRejectOpen(true)} className="gap-2">
                      <XCircle className="w-4 h-4" /> Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}
        </Tabs>
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reject Budget Request</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Label>Rejection Reason</Label>
            <Textarea placeholder="Explain why this request is being rejected..."
              value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={updateRequest.isPending}>Confirm Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
