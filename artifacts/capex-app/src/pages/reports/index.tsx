import { Link } from "wouter";
import { PageHeader } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useGetDashboardSummary, useGetBudgetByProject, useListPurchaseOrders, useListPaymentRequests, useListBudgetRequests, useListReallocations, useListForecasts } from "@workspace/api-client-react";
import { formatCurrency, formatCompactCurrency } from "@/lib/format";
import { FileSpreadsheet, FileText, TrendingUp, ShoppingCart, CreditCard, ArrowLeftRight, BarChart2 } from "lucide-react";

const reports = [
  {
    href: "/reports/budget-summary",
    title: "Budget Summary",
    description: "Full breakdown of approved, committed, paid, and remaining budget by project and CAPEX line.",
    icon: BarChart2,
    color: "text-blue-500",
    bg: "bg-blue-500/10",
    formats: ["Excel", "PDF"],
  },
  {
    href: "/reports/po-tracker",
    title: "Purchase Order Tracker",
    description: "All purchase orders with vendor, amount, status, and CAPEX allocation.",
    icon: ShoppingCart,
    color: "text-emerald-500",
    bg: "bg-emerald-500/10",
    formats: ["Excel", "PDF"],
  },
  {
    href: "/reports/payment-status",
    title: "Payment Status Report",
    description: "Payment requests, SWIFT references, and completion status across all POs.",
    icon: CreditCard,
    color: "text-violet-500",
    bg: "bg-violet-500/10",
    formats: ["Excel", "PDF"],
  },
  {
    href: "/reports/reallocation-history",
    title: "Reallocation History",
    description: "All budget transfers between CAPEX lines with approval history.",
    icon: ArrowLeftRight,
    color: "text-amber-500",
    bg: "bg-amber-500/10",
    formats: ["Excel", "PDF"],
  },
  {
    href: "/reports/forecast-summary",
    title: "Forecast Report",
    description: "Quarterly forecasts with month-by-month breakdown and variance analysis.",
    icon: TrendingUp,
    color: "text-rose-500",
    bg: "bg-rose-500/10",
    formats: ["Excel", "PDF"],
  },
  {
    href: "/reports/approval-log",
    title: "Approval Log",
    description: "Complete log of all budget request approvals, rejections, and pending items.",
    icon: FileText,
    color: "text-cyan-500",
    bg: "bg-cyan-500/10",
    formats: ["Excel", "PDF"],
  },
];

export default function Reports() {
  const { data: summary } = useGetDashboardSummary({ year: new Date().getFullYear() });
  const { data: byProject } = useGetBudgetByProject({ year: new Date().getFullYear() });
  const { data: orders } = useListPurchaseOrders({});
  const { data: payments } = useListPaymentRequests({});
  const { data: budgetReqs } = useListBudgetRequests({});
  const { data: reallocations } = useListReallocations({});

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Reports"
        subtitle="Generate and export reports in Excel or PDF format"
      />
      <div className="p-8 space-y-8">
        {/* Summary KPIs */}
        {summary && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total Budget</p>
                <p className="text-xl font-bold font-mono">{formatCompactCurrency(summary.totalApprovedBudget)}</p>
                <p className="text-xs text-muted-foreground">{summary.totalCapexLines} CAPEX lines</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Committed</p>
                <p className="text-xl font-bold font-mono">{formatCompactCurrency(summary.totalCommitted)}</p>
                <p className="text-xs text-muted-foreground">{summary.utilizationPercent}% utilized</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Paid</p>
                <p className="text-xl font-bold font-mono">{formatCompactCurrency(summary.totalPaid)}</p>
                <p className="text-xs text-muted-foreground">{orders?.filter(o => o.status === "paid").length} POs paid</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Pending Items</p>
                <p className="text-xl font-bold">{(summary.pendingBudgetRequests ?? 0) + (summary.pendingReallocations ?? 0) + (summary.pendingPayments ?? 0)}</p>
                <p className="text-xs text-muted-foreground">awaiting approval</p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Report cards grid */}
        <div>
          <h2 className="text-sm font-semibold mb-4 text-muted-foreground uppercase tracking-wide">Available Reports</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reports.map((r) => (
              <Card key={r.href} className="hover:border-primary/40 transition-colors group">
                <CardContent className="p-5">
                  <div className="flex items-start gap-3 mb-4">
                    <div className={`p-2 rounded-lg ${r.bg} shrink-0`}>
                      <r.icon className={`w-5 h-5 ${r.color}`} />
                    </div>
                    <div>
                      <p className="font-semibold text-sm">{r.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{r.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1.5">
                      {r.formats.map((f) => (
                        <span key={f} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 bg-muted rounded-full text-muted-foreground">
                          {f === "Excel" ? <FileSpreadsheet className="w-3 h-3 text-emerald-500" /> : <FileText className="w-3 h-3 text-red-500" />}
                          {f}
                        </span>
                      ))}
                    </div>
                    <Link href={r.href}>
                      <Button size="sm" variant="outline" className="h-7 text-xs">Open Report</Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
