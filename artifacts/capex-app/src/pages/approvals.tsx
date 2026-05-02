import { useGetPendingApprovals, useUpdateBudgetRequest, useUpdateReallocation, useUpdatePaymentRequest, useListUsers, getGetPendingApprovalsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { Link } from "wouter";
import { CheckCircle, XCircle, ExternalLink } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";

export default function Approvals() {
  const { data: pending, isLoading } = useGetPendingApprovals();
  const { data: users } = useListUsers();
  const updateBR = useUpdateBudgetRequest();
  const updateRealloc = useUpdateReallocation();
  const updatePayment = useUpdatePaymentRequest();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [approverId, setApproverId] = useState<number | undefined>();

  async function handleBR(id: number, status: "approved" | "rejected") {
    if (!approverId) { toast({ title: "Select an approver", variant: "destructive" }); return; }
    await updateBR.mutateAsync({ id, data: { status, approvedById: approverId, workflowStep: status } });
    await queryClient.invalidateQueries({ queryKey: getGetPendingApprovalsQueryKey() });
    toast({ title: `Budget request ${status}` });
  }

  async function handleRealloc(id: number, status: "approved" | "rejected") {
    if (!approverId) { toast({ title: "Select an approver", variant: "destructive" }); return; }
    await updateRealloc.mutateAsync({ id, data: { status, approvedById: approverId } });
    await queryClient.invalidateQueries({ queryKey: getGetPendingApprovalsQueryKey() });
    toast({ title: `Reallocation ${status}` });
  }

  async function handlePayment(id: number, status: "sent" | "completed" | "rejected") {
    await updatePayment.mutateAsync({ id, data: { status } });
    await queryClient.invalidateQueries({ queryKey: getGetPendingApprovalsQueryKey() });
    toast({ title: `Payment ${status}` });
  }

  const totalPending = (pending?.budgetRequests?.length ?? 0) + (pending?.reallocations?.length ?? 0) + (pending?.paymentRequests?.length ?? 0);

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Pending Approvals"
        subtitle={`${totalPending} items awaiting action`}
      />
      <div className="p-8 space-y-6">
        {/* Approver selector */}
        <Card className="border-primary/20">
          <CardContent className="p-4 flex items-center gap-4">
            <Label className="text-sm shrink-0">Acting as:</Label>
            <Select onValueChange={(v) => setApproverId(Number(v))}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder="Select budget controller..." />
              </SelectTrigger>
              <SelectContent>
                {users?.filter((u) => u.role === "budget_controller").map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {isLoading ? (
          <Skeleton className="h-64" />
        ) : (
          <>
            {/* Budget Requests */}
            {(pending?.budgetRequests?.length ?? 0) > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">Budget Requests ({pending?.budgetRequests?.length})</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">CAPEX</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Purpose</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Vendor</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Amount</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Requested By</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Date</th>
                        <th className="px-4 py-3 w-32" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pending?.budgetRequests?.map((br) => (
                        <tr key={br.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-mono text-xs">{br.capexCode ?? "-"}</td>
                          <td className="px-4 py-3 max-w-xs truncate">{br.purpose}</td>
                          <td className="px-4 py-3 text-muted-foreground">{br.vendorName ?? "-"}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(br.amount)}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{br.requestedByName ?? "-"}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(br.createdAt?.toString())}</td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1">
                              <Button size="icon" variant="ghost" className="w-7 h-7 text-green-500" onClick={() => handleBR(br.id, "approved")}><CheckCircle className="w-4 h-4" /></Button>
                              <Button size="icon" variant="ghost" className="w-7 h-7 text-destructive" onClick={() => handleBR(br.id, "rejected")}><XCircle className="w-4 h-4" /></Button>
                              <Link href={`/budget-requests/${br.id}`}><Button size="icon" variant="ghost" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button></Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            {/* Reallocations */}
            {(pending?.reallocations?.length ?? 0) > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">Reallocations ({pending?.reallocations?.length})</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">From</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">To</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Amount</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Reason</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Date</th>
                        <th className="px-4 py-3 w-32" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pending?.reallocations?.map((r) => (
                        <tr key={r.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-mono text-xs">{r.fromCapexCode ?? r.fromCapexId}</td>
                          <td className="px-4 py-3 font-mono text-xs">{r.toCapexCode ?? r.toCapexId}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(r.amount)}</td>
                          <td className="px-4 py-3 max-w-xs truncate text-muted-foreground">{r.reason}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(r.createdAt?.toString())}</td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1">
                              <Button size="icon" variant="ghost" className="w-7 h-7 text-green-500" onClick={() => handleRealloc(r.id, "approved")}><CheckCircle className="w-4 h-4" /></Button>
                              <Button size="icon" variant="ghost" className="w-7 h-7 text-destructive" onClick={() => handleRealloc(r.id, "rejected")}><XCircle className="w-4 h-4" /></Button>
                              <Link href={`/reallocations/${r.id}`}><Button size="icon" variant="ghost" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button></Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            {/* Payment Requests */}
            {(pending?.paymentRequests?.length ?? 0) > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">Payment Requests ({pending?.paymentRequests?.length})</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 border-b border-border">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">PO #</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Amount</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Requested By</th>
                        <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Date</th>
                        <th className="px-4 py-3 w-36" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pending?.paymentRequests?.map((p) => (
                        <tr key={p.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-mono text-xs">{p.poNumber ?? "-"}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(p.amount)}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{p.requestedByName ?? "-"}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(p.createdAt?.toString())}</td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1">
                              <Button size="sm" variant="ghost" className="h-7 text-xs text-green-500" onClick={() => handlePayment(p.id, "sent")}>Mark Sent</Button>
                              <Button size="sm" variant="ghost" className="h-7 text-xs text-blue-500" onClick={() => handlePayment(p.id, "completed")}>Complete</Button>
                              <Link href={`/payment-requests/${p.id}`}><Button size="icon" variant="ghost" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button></Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            {totalPending === 0 && (
              <div className="text-center py-20">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3 opacity-50" />
                <p className="text-muted-foreground">All caught up — no pending approvals</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
