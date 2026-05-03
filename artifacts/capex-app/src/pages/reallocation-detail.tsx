import { useRoute, Link } from "wouter";
import { useGetReallocation, useUpdateReallocation, useListUsers, getGetReallocationQueryKey, getListReallocationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, CheckCircle, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useState } from "react";

export default function ReallocationDetail() {
  const [, params] = useRoute("/reallocations/:id");
  const id = Number(params?.id);
  const { data: reallocation, isLoading } = useGetReallocation(id, { query: { enabled: !!id } });
  const { data: users } = useListUsers();
  const updateReallocation = useUpdateReallocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [approverId, setApproverId] = useState<number | undefined>();

  async function handle(status: "approved" | "rejected") {
    if (!approverId) { toast({ title: "Select an approver", variant: "destructive" }); return; }
    await updateReallocation.mutateAsync({ id, data: { status, approvedById: approverId } });
    await queryClient.invalidateQueries({ queryKey: getGetReallocationQueryKey(id) });
    await queryClient.invalidateQueries({ queryKey: getListReallocationsQueryKey() });
    toast({ title: `Reallocation ${status}` });
  }

  if (isLoading) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!reallocation) return <div className="p-8 text-muted-foreground">Not found</div>;

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title={reallocation.reallocationNumber ?? `Reallocation #${reallocation.id}`}
        subtitle={`${reallocation.fromCapexCode ?? reallocation.fromCapexId} → ${reallocation.toCapexCode ?? reallocation.toCapexId}`}
        actions={<Link href="/reallocations"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>}
      />
      <div className="p-8 space-y-6">
        <div className="grid grid-cols-4 gap-4">
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Ref #</p>
            <p className="text-sm font-mono font-semibold">{reallocation.reallocationNumber ?? `#${reallocation.id}`}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Status</p>
            <StatusBadge status={reallocation.status} />
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Amount</p>
            <p className="text-xl font-bold font-mono">{formatCurrency(reallocation.amount)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Requested By</p>
            <p className="text-sm font-medium">{reallocation.requestedByName ?? "-"}</p>
          </CardContent></Card>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-sm">Details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div><p className="text-xs text-muted-foreground mb-1">From CAPEX</p><p className="font-mono">{reallocation.fromCapexCode ?? reallocation.fromCapexId}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">To CAPEX</p><p className="font-mono">{reallocation.toCapexCode ?? reallocation.toCapexId}</p></div>
            {reallocation.childCapexCode && (
              <div><p className="text-xs text-muted-foreground mb-1">Child CAPEX</p><p className="font-mono">{reallocation.childCapexCode}</p></div>
            )}
            <div className="col-span-2"><p className="text-xs text-muted-foreground mb-1">Reason</p><p>{reallocation.reason}</p></div>
            <div><p className="text-xs text-muted-foreground mb-1">Created</p><p>{formatDate(reallocation.createdAt?.toString())}</p></div>
            {reallocation.approvedByName && (
              <div><p className="text-xs text-muted-foreground mb-1">Actioned By</p><p>{reallocation.approvedByName}</p></div>
            )}
          </CardContent>
        </Card>

        {reallocation.status === "pending" && (
          <Card className="border-primary/30">
            <CardHeader><CardTitle className="text-sm">Actions</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">Acting as (Budget Controller)</Label>
                <Select onValueChange={(v) => setApproverId(Number(v))}>
                  <SelectTrigger className="w-64"><SelectValue placeholder="Select approver..." /></SelectTrigger>
                  <SelectContent>
                    {users?.filter((u) => u.role === "budget_controller").map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-3">
                <Button onClick={() => handle("approved")} disabled={updateReallocation.isPending} className="gap-2">
                  <CheckCircle className="w-4 h-4" /> Approve
                </Button>
                <Button variant="destructive" onClick={() => handle("rejected")} disabled={updateReallocation.isPending} className="gap-2">
                  <XCircle className="w-4 h-4" /> Reject
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
