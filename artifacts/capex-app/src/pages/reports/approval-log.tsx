import { Link } from "wouter";
import { useListBudgetRequests } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, FileSpreadsheet, FileText } from "lucide-react";
import { exportToExcel, exportToPDF, formatMoney } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";

export default function ApprovalLogReport() {
  const { data: budgetReqs, isLoading } = useListBudgetRequests({});
  const { toast } = useToast();

  const totalAmount = budgetReqs?.reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const approvedAmount = budgetReqs?.filter(r => r.status === "approved").reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const pendingAmount = budgetReqs?.filter(r => r.status === "pending").reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const rejectedAmount = budgetReqs?.filter(r => r.status === "rejected").reduce((s, r) => s + Number(r.amount), 0) ?? 0;

  const rows = budgetReqs?.map((r) => ({
    id: String(r.id),
    capexCode: r.capexCode ?? "-",
    purpose: r.purpose,
    vendorName: r.vendorName ?? "-",
    amount: formatMoney(r.amount),
    status: r.status.toUpperCase(),
    workflowStep: r.workflowStep ?? "-",
    requestedByName: r.requestedByName ?? "-",
    approvedByName: r.approvedByName ?? "-",
    approvedAt: formatDate(r.approvedAt?.toString()),
    rejectionReason: r.rejectionReason ?? "-",
    createdAt: formatDate(r.createdAt?.toString()),
  })) ?? [];

  const cols = [
    { header: "#", key: "id", dataKey: "id", width: 10 },
    { header: "CAPEX Code", key: "capexCode", dataKey: "capexCode", width: 22 },
    { header: "Purpose", key: "purpose", dataKey: "purpose", width: 45 },
    { header: "Vendor", key: "vendorName", dataKey: "vendorName", width: 25 },
    { header: "Amount", key: "amount", dataKey: "amount", width: 20 },
    { header: "Status", key: "status", dataKey: "status", width: 16 },
    { header: "Workflow Step", key: "workflowStep", dataKey: "workflowStep", width: 20 },
    { header: "Requested By", key: "requestedByName", dataKey: "requestedByName", width: 22 },
    { header: "Approved/Rejected By", key: "approvedByName", dataKey: "approvedByName", width: 25 },
    { header: "Actioned At", key: "approvedAt", dataKey: "approvedAt", width: 20 },
    { header: "Rejection Reason", key: "rejectionReason", dataKey: "rejectionReason", width: 40 },
    { header: "Submitted", key: "createdAt", dataKey: "createdAt", width: 20 },
  ];

  function doExcelExport() {
    exportToExcel(
      [
        { name: "Budget Requests", columns: cols.map(c => ({ header: c.header, key: c.key, width: c.width })), rows },
        {
          name: "Summary",
          columns: [{ header: "Metric", key: "metric", width: 30 }, { header: "Value", key: "value", width: 20 }],
          rows: [
            { metric: "Total Requests", value: String(budgetReqs?.length ?? 0) },
            { metric: "Total Amount", value: formatMoney(totalAmount) },
            { metric: "Approved Amount", value: formatMoney(approvedAmount) },
            { metric: "Pending Amount", value: formatMoney(pendingAmount) },
            { metric: "Rejected Amount", value: formatMoney(rejectedAmount) },
            { metric: "Approval Rate", value: budgetReqs?.length ? `${Math.round((budgetReqs.filter(r => r.status === "approved").length / budgetReqs.length) * 100)}%` : "0%" },
            { metric: "Generated", value: new Date().toLocaleString() },
          ],
        },
      ],
      "Approval-Log-Report"
    );
    toast({ title: "Excel report downloaded" });
  }

  function doPDFExport() {
    exportToPDF(
      [{ columns: cols.map(c => ({ header: c.header, dataKey: c.dataKey, width: c.width })), rows }],
      {
        title: "Budget Approval Log",
        subtitle: `${budgetReqs?.length ?? 0} requests · Total: ${formatMoney(totalAmount)}`,
        filename: "Approval-Log-Report",
        meta: [
          { label: "Total Requests", value: String(budgetReqs?.length ?? 0) },
          { label: "Approved", value: formatMoney(approvedAmount) },
          { label: "Pending", value: formatMoney(pendingAmount) },
          { label: "Rejected", value: formatMoney(rejectedAmount) },
        ],
      }
    );
    toast({ title: "PDF report downloaded" });
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Approval Log"
        subtitle="Budget request approvals, rejections, and pending items"
        actions={
          <div className="flex items-center gap-2">
            <Link href="/reports"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Reports</Button></Link>
            <Button variant="outline" size="sm" onClick={doExcelExport} disabled={isLoading} className="gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" /> Excel
            </Button>
            <Button variant="outline" size="sm" onClick={doPDFExport} disabled={isLoading} className="gap-1.5">
              <FileText className="w-3.5 h-3.5 text-red-500" /> PDF
            </Button>
          </div>
        }
      />
      <div className="p-8 space-y-6">
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: "Total Requested", value: formatCurrency(totalAmount), color: "" },
            { label: "Approved", value: formatCurrency(approvedAmount), color: "text-emerald-600" },
            { label: "Pending", value: formatCurrency(pendingAmount), color: "text-amber-600" },
            { label: "Rejected", value: formatCurrency(rejectedAmount), color: "text-red-600" },
          ].map((s) => (
            <Card key={s.label}><CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{s.label}</p>
              <p className={`text-xl font-bold font-mono ${s.color}`}>{s.value}</p>
              <p className="text-xs text-muted-foreground">
                {budgetReqs?.filter(r => {
                  if (s.label === "Total Requested") return true;
                  const m: Record<string, string> = { "Approved": "approved", "Pending": "pending", "Rejected": "rejected" };
                  return r.status === m[s.label];
                }).length} requests
              </p>
            </CardContent></Card>
          ))}
        </div>

        {isLoading ? <Skeleton className="h-64" /> : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  {["CAPEX", "Purpose", "Vendor", "Amount", "Status", "Workflow Step", "Requested By", "Actioned By", "Actioned At", "Submitted"].map(h => (
                    <th key={h} className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide first:pl-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!budgetReqs || budgetReqs.length === 0 ? (
                  <tr><td colSpan={10} className="text-center py-12 text-muted-foreground">No budget requests found</td></tr>
                ) : budgetReqs.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono text-xs">{r.capexCode ?? "-"}</td>
                    <td className="px-3 py-2.5 text-xs max-w-[160px] truncate">{r.purpose}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{r.vendorName ?? "-"}</td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold">{formatCurrency(r.amount)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={r.status} /></td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{r.workflowStep ?? "-"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{r.requestedByName ?? "-"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{r.approvedByName ?? "-"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(r.approvedAt?.toString())}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(r.createdAt?.toString())}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
