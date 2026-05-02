import { useRoute, Link } from "wouter";
import { useGetPaymentRequest, useUpdatePaymentRequest, getGetPaymentRequestQueryKey, getListPaymentRequestsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useState } from "react";

export default function PaymentRequestDetail() {
  const [, params] = useRoute("/payment-requests/:id");
  const id = Number(params?.id);
  const { data: payment, isLoading } = useGetPaymentRequest(id, { query: { enabled: !!id } });
  const updatePayment = useUpdatePaymentRequest();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [newStatus, setNewStatus] = useState("");
  const [swiftRef, setSwiftRef] = useState("");

  async function handleUpdate() {
    const update: Record<string, unknown> = {};
    if (newStatus) update.status = newStatus;
    if (swiftRef) update.swiftReference = swiftRef;
    if (newStatus === "sent") update.sentAt = new Date().toISOString();
    if (newStatus === "completed") update.completedAt = new Date().toISOString();
    await updatePayment.mutateAsync({ id, data: update as any });
    await queryClient.invalidateQueries({ queryKey: getGetPaymentRequestQueryKey(id) });
    await queryClient.invalidateQueries({ queryKey: getListPaymentRequestsQueryKey() });
    toast({ title: "Payment request updated" });
    setNewStatus(""); setSwiftRef("");
  }

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!payment) return <div className="p-8 text-muted-foreground">Not found</div>;

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title={`Payment Request #${payment.id}`}
        subtitle={`PO: ${payment.poNumber ?? payment.purchaseOrderId}`}
        actions={<Link href="/payment-requests"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>}
      />
      <div className="p-8 space-y-6">
        <div className="grid grid-cols-3 gap-4">
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Status</p>
            <StatusBadge status={payment.status} />
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Amount</p>
            <p className="text-xl font-bold font-mono">{formatCurrency(payment.amount)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Requested By</p>
            <p className="text-sm font-medium">{payment.requestedByName ?? "-"}</p>
          </CardContent></Card>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-sm">Details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div><p className="text-xs text-muted-foreground mb-1">PO #</p><p className="font-mono">{payment.poNumber ?? "-"}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Swift Reference</p><p className="font-mono">{payment.swiftReference ?? "-"}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Sent At</p><p>{formatDate(payment.sentAt?.toString())}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Completed At</p><p>{formatDate(payment.completedAt?.toString())}</p></div>
            {payment.bankDetails && <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Bank Details</p><p className="font-mono text-xs bg-muted p-2 rounded">{payment.bankDetails}</p></div>}
            {payment.notes && <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Notes</p><p>{payment.notes}</p></div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Update Payment</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">New Status</Label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger><SelectValue placeholder="Update status..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sent">Sent</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">SWIFT Reference</Label>
                <Input placeholder="e.g. SWIFT-REF-123" value={swiftRef} onChange={(e) => setSwiftRef(e.target.value)} />
              </div>
            </div>
            <Button onClick={handleUpdate} disabled={(!newStatus && !swiftRef) || updatePayment.isPending} size="sm">
              Update Payment
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
