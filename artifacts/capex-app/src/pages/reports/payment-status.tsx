import { Link } from "wouter";
import { useListPaymentRequests } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, FileSpreadsheet, FileText } from "lucide-react";
import { exportToExcel, exportToPDF, formatMoney } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";

export default function PaymentStatusReport() {
  const { data: payments, isLoading } = useListPaymentRequests({});
  const { toast } = useToast();

  const totalAmount = payments?.reduce((s, p) => s + Number(p.amount), 0) ?? 0;
  const completedAmount = payments?.filter(p => p.status === "completed").reduce((s, p) => s + Number(p.amount), 0) ?? 0;
  const pendingAmount = payments?.filter(p => p.status === "pending").reduce((s, p) => s + Number(p.amount), 0) ?? 0;
  const sentAmount = payments?.filter(p => p.status === "sent").reduce((s, p) => s + Number(p.amount), 0) ?? 0;

  const rows = payments?.map((p) => ({
    id: String(p.id),
    poNumber: p.poNumber ?? "-",
    amount: formatMoney(p.amount),
    status: p.status.toUpperCase(),
    swiftReference: p.swiftReference ?? "-",
    requestedByName: p.requestedByName ?? "-",
    sentAt: formatDate(p.sentAt?.toString()),
    completedAt: formatDate(p.completedAt?.toString()),
    createdAt: formatDate(p.createdAt?.toString()),
    notes: p.notes ?? "-",
  })) ?? [];

  const cols = [
    { header: "ID", key: "id", dataKey: "id", width: 10 },
    { header: "PO Number", key: "poNumber", dataKey: "poNumber", width: 22 },
    { header: "Amount", key: "amount", dataKey: "amount", width: 20 },
    { header: "Status", key: "status", dataKey: "status", width: 16 },
    { header: "SWIFT Reference", key: "swiftReference", dataKey: "swiftReference", width: 28 },
    { header: "Requested By", key: "requestedByName", dataKey: "requestedByName", width: 22 },
    { header: "Sent At", key: "sentAt", dataKey: "sentAt", width: 20 },
    { header: "Completed At", key: "completedAt", dataKey: "completedAt", width: 20 },
    { header: "Created", key: "createdAt", dataKey: "createdAt", width: 20 },
    { header: "Notes", key: "notes", dataKey: "notes", width: 35 },
  ];

  function doExcelExport() {
    exportToExcel(
      [
        { name: "Payments", columns: cols.map(c => ({ header: c.header, key: c.key, width: c.width })), rows },
        {
          name: "Summary",
          columns: [{ header: "Metric", key: "metric", width: 30 }, { header: "Value", key: "value", width: 20 }],
          rows: [
            { metric: "Total Payments", value: String(payments?.length ?? 0) },
            { metric: "Total Amount", value: formatMoney(totalAmount) },
            { metric: "Completed", value: formatMoney(completedAmount) },
            { metric: "Sent (Pending Completion)", value: formatMoney(sentAmount) },
            { metric: "Pending (Not Sent)", value: formatMoney(pendingAmount) },
            { metric: "Generated", value: new Date().toLocaleString() },
          ],
        },
      ],
      "Payment-Status-Report"
    );
    toast({ title: "Excel report downloaded" });
  }

  function doPDFExport() {
    exportToPDF(
      [{ columns: cols.map(c => ({ header: c.header, dataKey: c.dataKey, width: c.width })), rows }],
      {
        title: "Payment Status Report",
        subtitle: `${payments?.length ?? 0} payment requests`,
        filename: "Payment-Status-Report",
        meta: [
          { label: "Total", value: formatMoney(totalAmount) },
          { label: "Completed", value: formatMoney(completedAmount) },
          { label: "Sent", value: formatMoney(sentAmount) },
          { label: "Pending", value: formatMoney(pendingAmount) },
        ],
      }
    );
    toast({ title: "PDF report downloaded" });
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Payment Status Report"
        subtitle="Payment requests, SWIFT references, and completion status"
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
            { label: "Total", value: formatCurrency(totalAmount), color: "" },
            { label: "Completed", value: formatCurrency(completedAmount), color: "text-emerald-600" },
            { label: "Sent", value: formatCurrency(sentAmount), color: "text-blue-600" },
            { label: "Pending", value: formatCurrency(pendingAmount), color: "text-amber-600" },
          ].map((s) => (
            <Card key={s.label}><CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{s.label}</p>
              <p className={`text-xl font-bold font-mono ${s.color}`}>{s.value}</p>
            </CardContent></Card>
          ))}
        </div>

        {isLoading ? <Skeleton className="h-64" /> : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  {["PO #", "Amount", "Status", "SWIFT Ref", "Requested By", "Sent At", "Completed At", "Created", "Notes"].map((h) => (
                    <th key={h} className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide first:pl-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!payments || payments.length === 0 ? (
                  <tr><td colSpan={9} className="text-center py-12 text-muted-foreground">No payment requests found</td></tr>
                ) : payments.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono text-xs">{p.poNumber ?? "-"}</td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold">{formatCurrency(p.amount)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={p.status} /></td>
                    <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">{p.swiftReference ?? "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{p.requestedByName ?? "-"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(p.sentAt?.toString())}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(p.completedAt?.toString())}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(p.createdAt?.toString())}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground max-w-[150px] truncate">{p.notes ?? "-"}</td>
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
