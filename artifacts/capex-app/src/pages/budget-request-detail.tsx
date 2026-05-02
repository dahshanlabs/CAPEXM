import { useRoute, Link } from "wouter";
import { useGetBudgetRequest, useUpdateBudgetRequest, useListUsers, getGetBudgetRequestQueryKey, getListBudgetRequestsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, CheckCircle, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { Label } from "@/components/ui/label";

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
        title={`Budget Request #${request.id}`}
        subtitle={request.purpose}
        actions={
          <Link href="/budget-requests"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>
        }
      />
      <div className="p-8 space-y-6">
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

        <Card>
          <CardHeader><CardTitle className="text-sm">Request Details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div><p className="text-xs text-muted-foreground mb-1">CAPEX Code</p><p className="font-mono">{request.capexCode ?? "-"}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Requested By</p><p>{request.requestedByName ?? "-"}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Vendor</p><p>{request.vendorName ?? "-"}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Created</p><p>{formatDate(request.createdAt?.toString())}</p></div>
            <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Purpose</p><p>{request.purpose}</p></div>
            {request.notes && <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Notes</p><p>{request.notes}</p></div>}
            {request.rejectionReason && (
              <div className="col-span-2 p-3 bg-red-500/5 border border-red-500/20 rounded-md">
                <p className="text-xs text-red-500 mb-1">Rejection Reason</p>
                <p className="text-sm">{request.rejectionReason}</p>
              </div>
            )}
            {request.approvedByName && (
              <div><p className="text-xs text-muted-foreground mb-1">Actioned By</p><p>{request.approvedByName} on {formatDate(request.approvedAt?.toString())}</p></div>
            )}
          </CardContent>
        </Card>

        {canAction && (
          <Card className="border-primary/30">
            <CardHeader><CardTitle className="text-sm">Actions</CardTitle></CardHeader>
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
        )}
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reject Budget Request</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Label>Rejection Reason</Label>
            <Textarea
              placeholder="Explain why this request is being rejected..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
            />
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
