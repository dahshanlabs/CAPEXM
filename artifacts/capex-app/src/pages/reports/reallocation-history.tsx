import { Link } from "wouter";
import { useListReallocations } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, FileSpreadsheet, FileText } from "lucide-react";
import { exportToExcel, exportToPDF, formatMoney } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";

export default function ReallocationHistoryReport() {
  const { data: reallocations, isLoading } = useListReallocations({});
  const { toast } = useToast();

  const totalAmount = reallocations?.reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const approvedAmount = reallocations?.filter(r => r.status === "approved").reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const pendingAmount = reallocations?.filter(r => r.status === "pending").reduce((s, r) => s + Number(r.amount), 0) ?? 0;

  const rows = reallocations?.map((r) => ({
    id: String(r.id),
    fromCapexCode: r.fromCapexCode ?? String(r.fromCapexId),
    toCapexCode: r.toCapexCode ?? String(r.toCapexId),
    amount: formatMoney(r.amount),
    reason: r.reason,
    status: r.status.toUpperCase(),
    requestedByName: r.requestedByName ?? "-",
    approvedByName: r.approvedByName ?? "-",
    approvedAt: formatDate(r.approvedAt?.toString()),
    createdAt: formatDate(r.createdAt?.toString()),
  })) ?? [];

  const cols = [
    { header: "#", key: "id", dataKey: "id", width: 10 },
    { header: "From CAPEX", key: "fromCapexCode", dataKey: "fromCapexCode", width: 22 },
    { header: "To CAPEX", key: "toCapexCode", dataKey: "toCapexCode", width: 22 },
    { header: "Amount", key: "amount", dataKey: "amount", width: 20 },
    { header: "Reason", key: "reason", dataKey: "reason", width: 50 },
    { header: "Status", key: "status", dataKey: "status", width: 16 },
    { header: "Requested By", key: "requestedByName", dataKey: "requestedByName", width: 22 },
    { header: "Approved By", key: "approvedByName", dataKey: "approvedByName", width: 22 },
    { header: "Approved At", key: "approvedAt", dataKey: "approvedAt", width: 20 },
    { header: "Created", key: "createdAt", dataKey: "createdAt", width: 20 },
  ];

  function doExcelExport() {
    exportToExcel(
      [
        { name: "Reallocations", columns: cols.map(c => ({ header: c.header, key: c.key, width: c.width })), rows },
        {
          name: "Summary",
          columns: [{ header: "Metric", key: "metric", width: 30 }, { header: "Value", key: "value", width: 20 }],
          rows: [
            { metric: "Total Reallocations", value: String(reallocations?.length ?? 0) },
            { metric: "Total Amount", value: formatMoney(totalAmount) },
            { metric: "Approved", value: formatMoney(approvedAmount) },
            { metric: "Pending", value: formatMoney(pendingAmount) },
            { metric: "Generated", value: new Date().toLocaleString() },
          ],
        },
      ],
      "Reallocation-History-Report"
    );
    toast({ title: "Excel report downloaded" });
  }

  function doPDFExport() {
    exportToPDF(
      [{ columns: cols.map(c => ({ header: c.header, dataKey: c.dataKey, width: c.width })), rows }],
      {
        title: "Reallocation History",
        subtitle: `${reallocations?.length ?? 0} transfers · Total: ${formatMoney(totalAmount)}`,
        filename: "Reallocation-History-Report",
        meta: [
          { label: "Total", value: formatMoney(totalAmount) },
          { label: "Approved", value: formatMoney(approvedAmount) },
          { label: "Pending", value: formatMoney(pendingAmount) },
          { label: "Count", value: String(reallocations?.length ?? 0) },
        ],
      }
    );
    toast({ title: "PDF report downloaded" });
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Reallocation History"
        subtitle="All budget transfers between CAPEX lines with approval status"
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
        <div className="grid grid-cols-3 gap-4">
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total Reallocated</p>
            <p className="text-2xl font-bold font-mono">{formatCurrency(totalAmount)}</p>
            <p className="text-xs text-muted-foreground">{reallocations?.length ?? 0} transfers</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Approved</p>
            <p className="text-2xl font-bold font-mono text-emerald-600">{formatCurrency(approvedAmount)}</p>
            <p className="text-xs text-muted-foreground">{reallocations?.filter(r => r.status === "approved").length} transfers</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Pending Approval</p>
            <p className="text-2xl font-bold font-mono text-amber-600">{formatCurrency(pendingAmount)}</p>
            <p className="text-xs text-muted-foreground">{reallocations?.filter(r => r.status === "pending").length} transfers</p>
          </CardContent></Card>
        </div>

        {isLoading ? <Skeleton className="h-64" /> : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  {["#", "From CAPEX", "To CAPEX", "Amount", "Reason", "Status", "Requested By", "Approved By", "Approved At", "Created"].map((h) => (
                    <th key={h} className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide first:pl-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!reallocations || reallocations.length === 0 ? (
                  <tr><td colSpan={10} className="text-center py-12 text-muted-foreground">No reallocations found</td></tr>
                ) : reallocations.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{r.id}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{r.fromCapexCode ?? r.fromCapexId}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{r.toCapexCode ?? r.toCapexId}</td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold">{formatCurrency(r.amount)}</td>
                    <td className="px-3 py-2.5 text-xs max-w-[200px] truncate text-muted-foreground">{r.reason}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={r.status} /></td>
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
