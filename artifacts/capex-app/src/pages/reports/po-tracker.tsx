import { useState } from "react";
import { Link } from "wouter";
import { useListPurchaseOrders } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, FileSpreadsheet, FileText, Search } from "lucide-react";
import { exportToExcel, exportToPDF, formatMoney } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";

const STATUS_COLORS: Record<string, string> = {
  paid: "text-emerald-600",
  committed: "text-blue-600",
  partially_paid: "text-amber-600",
  draft: "text-muted-foreground",
  cancelled: "text-destructive",
};

export default function POTrackerReport() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const { data: orders, isLoading } = useListPurchaseOrders({});
  const { toast } = useToast();

  const filtered = orders?.filter((o) => {
    const matchStatus = statusFilter === "all" || o.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !q || o.poNumber.toLowerCase().includes(q) || o.vendorName.toLowerCase().includes(q) || (o.capexCode ?? "").toLowerCase().includes(q);
    return matchStatus && matchSearch;
  }) ?? [];

  const totalAmount = filtered.reduce((s, o) => s + Number(o.amount), 0);
  const paidAmount = filtered.filter(o => o.status === "paid").reduce((s, o) => s + Number(o.amount), 0);
  const committedAmount = filtered.filter(o => ["committed", "partially_paid"].includes(o.status)).reduce((s, o) => s + Number(o.amount), 0);

  const cols = [
    { header: "PO Number", key: "poNumber", dataKey: "poNumber", width: 22 },
    { header: "CAPEX Code", key: "capexCode", dataKey: "capexCode", width: 22 },
    { header: "Vendor Name", key: "vendorName", dataKey: "vendorName", width: 30 },
    { header: "Description", key: "description", dataKey: "description", width: 40 },
    { header: "Amount", key: "amount", dataKey: "amount", width: 20 },
    { header: "Status", key: "status", dataKey: "status", width: 18 },
    { header: "PO Date", key: "poDate", dataKey: "poDate", width: 18 },
    { header: "Expected Delivery", key: "expectedDelivery", dataKey: "expectedDelivery", width: 22 },
    { header: "Created By", key: "createdByName", dataKey: "createdByName", width: 22 },
  ];

  const rows = filtered.map((o) => ({
    poNumber: o.poNumber,
    capexCode: o.capexCode ?? "-",
    vendorName: o.vendorName,
    description: o.description,
    amount: formatMoney(o.amount),
    status: o.status.replace("_", " ").toUpperCase(),
    poDate: formatDate(o.poDate),
    expectedDelivery: formatDate(o.expectedDelivery),
    createdByName: o.createdByName ?? "-",
  }));

  function doExcelExport() {
    exportToExcel(
      [
        {
          name: "Purchase Orders",
          columns: cols.map((c) => ({ header: c.header, key: c.key, width: c.width })),
          rows,
        },
        {
          name: "Summary",
          columns: [{ header: "Metric", key: "metric", width: 30 }, { header: "Value", key: "value", width: 20 }],
          rows: [
            { metric: "Total POs", value: String(filtered.length) },
            { metric: "Total Amount", value: formatMoney(totalAmount) },
            { metric: "Paid", value: formatMoney(paidAmount) },
            { metric: "Committed", value: formatMoney(committedAmount) },
            { metric: "Generated", value: new Date().toLocaleString() },
          ],
        },
      ],
      "PO-Tracker-Report"
    );
    toast({ title: "Excel report downloaded" });
  }

  function doPDFExport() {
    exportToPDF(
      [{ columns: cols.map((c) => ({ header: c.header, dataKey: c.dataKey, width: c.width })), rows }],
      {
        title: "Purchase Order Tracker",
        subtitle: `${filtered.length} POs · Total: ${formatMoney(totalAmount)}`,
        filename: "PO-Tracker-Report",
        meta: [
          { label: "Total POs", value: String(filtered.length) },
          { label: "Total Amount", value: formatMoney(totalAmount) },
          { label: "Paid", value: formatMoney(paidAmount) },
          { label: "Committed", value: formatMoney(committedAmount) },
        ],
      }
    );
    toast({ title: "PDF report downloaded" });
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Purchase Order Tracker"
        subtitle="All POs with vendor, amount, status and CAPEX allocation"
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
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total PO Value</p>
            <p className="text-2xl font-bold font-mono">{formatCurrency(totalAmount)}</p>
            <p className="text-xs text-muted-foreground">{filtered.length} purchase orders</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Paid</p>
            <p className="text-2xl font-bold font-mono text-emerald-600">{formatCurrency(paidAmount)}</p>
            <p className="text-xs text-muted-foreground">{filtered.filter(o => o.status === "paid").length} POs fully paid</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Committed / In-Progress</p>
            <p className="text-2xl font-bold font-mono text-blue-600">{formatCurrency(committedAmount)}</p>
            <p className="text-xs text-muted-foreground">{filtered.filter(o => ["committed", "partially_paid"].includes(o.status)).length} POs outstanding</p>
          </CardContent></Card>
        </div>

        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search PO number, vendor, CAPEX code..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="committed">Committed</SelectItem>
              <SelectItem value="partially_paid">Partially Paid</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? <Skeleton className="h-64" /> : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  {["PO #", "CAPEX", "Vendor", "Description", "Amount", "Status", "PO Date", "Expected Delivery", "Created By"].map((h) => (
                    <th key={h} className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide first:pl-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 ? (
                  <tr><td colSpan={9} className="text-center py-12 text-muted-foreground">No purchase orders found</td></tr>
                ) : filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{o.poNumber}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">{o.capexCode ?? "-"}</td>
                    <td className="px-3 py-2.5">{o.vendorName}</td>
                    <td className="px-3 py-2.5 max-w-[180px] truncate text-muted-foreground">{o.description}</td>
                    <td className={`px-3 py-2.5 font-mono text-xs font-semibold ${STATUS_COLORS[o.status] ?? ""}`}>{formatCurrency(o.amount)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={o.status} /></td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(o.poDate)}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(o.expectedDelivery)}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{o.createdByName ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
              {filtered.length > 0 && (
                <tfoot className="border-t border-border bg-muted/20">
                  <tr>
                    <td colSpan={4} className="px-4 py-2.5 text-xs font-semibold">Total ({filtered.length} POs)</td>
                    <td className="px-3 py-2.5 font-mono text-xs font-bold">{formatCurrency(totalAmount)}</td>
                    <td colSpan={4} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
