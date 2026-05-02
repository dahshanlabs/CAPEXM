import { useRoute, Link } from "wouter";
import { useGetPurchaseOrder, useUpdatePurchaseOrder, useListPaymentRequests, useCreatePaymentRequest, useListUsers, getGetPurchaseOrderQueryKey, getListPurchaseOrdersQueryKey, getListPaymentRequestsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, Plus } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const paymentSchema = z.object({
  amount: z.number().positive(),
  requestedById: z.number().int().positive("Select user"),
  bankDetails: z.string().optional(),
  notes: z.string().optional(),
});
type PaymentFormValues = z.infer<typeof paymentSchema>;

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
  const [newStatus, setNewStatus] = useState<string>("");

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: po?.amount ?? 0 },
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
    form.reset();
  }

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!po) return <div className="p-8 text-muted-foreground">Not found</div>;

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
        <div className="grid grid-cols-4 gap-4">
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Status</p>
            <StatusBadge status={po.status} />
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Amount</p>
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

        <Card>
          <CardHeader><CardTitle className="text-sm">PO Details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div><p className="text-xs text-muted-foreground mb-1">Vendor Email</p><p>{po.vendorEmail ?? "-"}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Created By</p><p>{po.createdByName ?? "-"}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Expected Delivery</p><p>{formatDate(po.expectedDelivery)}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Created At</p><p>{formatDate(po.createdAt?.toString())}</p></div>
            <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Description</p><p>{po.description}</p></div>
            {po.notes && <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Notes</p><p>{po.notes}</p></div>}
          </CardContent>
        </Card>

        {/* Update Status */}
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

        {/* Payment Requests */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Payment Requests ({payments?.length ?? 0})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {!payments || payments.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">No payment requests yet</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b border-border">
                  <tr>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Amount</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Swift Ref</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Requested By</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(p.amount)}</td>
                      <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{p.swiftReference ?? "-"}</td>
                      <td className="px-4 py-3 text-muted-foreground text-xs">{p.requestedByName ?? "-"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(p.createdAt?.toString())}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Payment Request</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitPayment)} className="space-y-4">
              <FormField control={form.control} name="amount" render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount ($)</FormLabel>
                  <FormControl><Input type="number" step="0.01" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="requestedById" render={({ field }) => (
                <FormItem>
                  <FormLabel>Requested By</FormLabel>
                  <Select onValueChange={(v) => field.onChange(Number(v))}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Select user..." /></SelectTrigger></FormControl>
                    <SelectContent>
                      {users?.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="bankDetails" render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank Details (for SWIFT)</FormLabel>
                  <FormControl><Textarea placeholder="IBAN / SWIFT / bank details..." rows={2} {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="notes" render={({ field }) => (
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
    </div>
  );
}
