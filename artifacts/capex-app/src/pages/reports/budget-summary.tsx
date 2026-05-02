import { useState } from "react";
import { Link } from "wouter";
import { useGetBudgetByProject, useListCapexItems } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { BudgetBar } from "@/components/budget-bar";
import { formatCurrency, formatCompactCurrency } from "@/lib/format";
import { ArrowLeft, FileSpreadsheet, FileText } from "lucide-react";
import { exportToExcel, exportToPDF, formatMoney, formatPct } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";

const YEARS = ["2024", "2025", "2026", "2027"];

export default function BudgetSummaryReport() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const { data: byProject, isLoading } = useGetBudgetByProject({ year: Number(year) });
  const { data: capexItems } = useListCapexItems({ year: Number(year) });
  const { toast } = useToast();

  const totalBudget = byProject?.reduce((s, p) => s + p.totalBudget, 0) ?? 0;
  const totalCommitted = byProject?.reduce((s, p) => s + p.committed, 0) ?? 0;
  const totalPaid = byProject?.reduce((s, p) => s + p.paid, 0) ?? 0;
  const totalRemaining = totalBudget - totalCommitted;

  function doExcelExport() {
    if (!byProject || !capexItems) return;
    exportToExcel(
      [
        {
          name: "By Project",
          columns: [
            { header: "Project Code", key: "projectCode", width: 18 },
            { header: "Project Name", key: "projectName", width: 35 },
            { header: "Department", key: "department", width: 16 },
            { header: "Approved Budget", key: "totalBudget", width: 18 },
            { header: "Committed (POs)", key: "committed", width: 18 },
            { header: "Paid", key: "paid", width: 15 },
            { header: "Remaining", key: "remaining", width: 15 },
            { header: "Utilization %", key: "utilizationPercent", width: 14 },
            { header: "CAPEX Lines", key: "capexCount", width: 14 },
          ],
          rows: byProject.map((p) => ({
            projectCode: p.projectCode,
            projectName: p.projectName,
            department: p.department,
            totalBudget: formatMoney(p.totalBudget),
            committed: formatMoney(p.committed),
            paid: formatMoney(p.paid),
            remaining: formatMoney(p.remaining),
            utilizationPercent: `${p.utilizationPercent}%`,
            capexCount: p.capexCount,
          })),
        },
        {
          name: "By CAPEX Line",
          columns: [
            { header: "CAPEX Code", key: "capexCode", width: 18 },
            { header: "Description", key: "description", width: 35 },
            { header: "Category", key: "category", width: 16 },
            { header: "Status", key: "status", width: 12 },
            { header: "Approved Budget", key: "approvedBudget", width: 18 },
            { header: "Committed", key: "committedAmount", width: 15 },
            { header: "Paid", key: "paidAmount", width: 15 },
            { header: "Remaining", key: "remainingBudget", width: 15 },
          ],
          rows: capexItems.map((c) => ({
            capexCode: c.capexCode,
            description: c.description,
            category: c.category ?? "-",
            status: c.status,
            approvedBudget: formatMoney(c.approvedBudget),
            committedAmount: formatMoney(c.committedAmount),
            paidAmount: formatMoney(c.paidAmount),
            remainingBudget: formatMoney(c.remainingBudget),
          })),
        },
        {
          name: "Summary",
          columns: [
            { header: "Metric", key: "metric", width: 30 },
            { header: "Value", key: "value", width: 20 },
          ],
          rows: [
            { metric: "Report Year", value: year },
            { metric: "Total Approved Budget", value: formatMoney(totalBudget) },
            { metric: "Total Committed (POs)", value: formatMoney(totalCommitted) },
            { metric: "Total Paid", value: formatMoney(totalPaid) },
            { metric: "Total Remaining", value: formatMoney(totalRemaining) },
            { metric: "Overall Utilization", value: totalBudget > 0 ? `${Math.round((totalCommitted / totalBudget) * 100)}%` : "0%" },
            { metric: "Active Projects", value: String(byProject?.length ?? 0) },
            { metric: "Total CAPEX Lines", value: String(capexItems?.length ?? 0) },
            { metric: "Generated", value: new Date().toLocaleString() },
          ],
        },
      ],
      `Budget-Summary-${year}`
    );
    toast({ title: "Excel report downloaded" });
  }

  function doPDFExport() {
    if (!byProject || !capexItems) return;
    exportToPDF(
      [
        {
          title: "Budget by Project",
          columns: [
            { header: "Project Code", dataKey: "projectCode", width: 28 },
            { header: "Project Name", dataKey: "projectName", width: 55 },
            { header: "Department", dataKey: "department", width: 28 },
            { header: "Approved Budget", dataKey: "totalBudget", width: 30 },
            { header: "Committed", dataKey: "committed", width: 28 },
            { header: "Paid", dataKey: "paid", width: 25 },
            { header: "Remaining", dataKey: "remaining", width: 25 },
            { header: "Util %", dataKey: "utilizationPercent", width: 18 },
          ],
          rows: byProject.map((p) => ({
            projectCode: p.projectCode,
            projectName: p.projectName,
            department: p.department,
            totalBudget: formatMoney(p.totalBudget),
            committed: formatMoney(p.committed),
            paid: formatMoney(p.paid),
            remaining: formatMoney(p.remaining),
            utilizationPercent: `${p.utilizationPercent}%`,
          })),
        },
        {
          title: "Budget by CAPEX Line",
          columns: [
            { header: "CAPEX Code", dataKey: "capexCode", width: 28 },
            { header: "Description", dataKey: "description", width: 60 },
            { header: "Category", dataKey: "category", width: 22 },
            { header: "Status", dataKey: "status", width: 18 },
            { header: "Approved Budget", dataKey: "approvedBudget", width: 30 },
            { header: "Committed", dataKey: "committedAmount", width: 28 },
            { header: "Paid", dataKey: "paidAmount", width: 25 },
            { header: "Remaining", dataKey: "remainingBudget", width: 25 },
          ],
          rows: capexItems.map((c) => ({
            capexCode: c.capexCode,
            description: c.description,
            category: c.category ?? "-",
            status: c.status,
            approvedBudget: formatMoney(c.approvedBudget),
            committedAmount: formatMoney(c.committedAmount),
            paidAmount: formatMoney(c.paidAmount),
            remainingBudget: formatMoney(c.remainingBudget),
          })),
        },
      ],
      {
        title: "Budget Summary Report",
        subtitle: `FY ${year}`,
        filename: `Budget-Summary-${year}`,
        meta: [
          { label: "Year", value: year },
          { label: "Total Budget", value: formatMoney(totalBudget) },
          { label: "Committed", value: formatMoney(totalCommitted) },
          { label: "Utilization", value: totalBudget > 0 ? `${Math.round((totalCommitted / totalBudget) * 100)}%` : "0%" },
        ],
      }
    );
    toast({ title: "PDF report downloaded" });
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Budget Summary Report"
        subtitle="Approved, committed, paid, and remaining budget by project and CAPEX line"
        actions={
          <div className="flex items-center gap-2">
            <Link href="/reports"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Reports</Button></Link>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="w-24 h-8"><SelectValue /></SelectTrigger>
              <SelectContent>{YEARS.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
            </Select>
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
        {/* Totals */}
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: "Total Approved", value: formatCompactCurrency(totalBudget), sub: `${byProject?.length ?? 0} projects` },
            { label: "Committed (POs)", value: formatCompactCurrency(totalCommitted), sub: totalBudget > 0 ? `${Math.round((totalCommitted / totalBudget) * 100)}% utilized` : "0%" },
            { label: "Paid", value: formatCompactCurrency(totalPaid), sub: "Actual spend" },
            { label: "Remaining", value: formatCompactCurrency(totalRemaining), sub: "vs committed" },
          ].map((s) => (
            <Card key={s.label}><CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{s.label}</p>
              <p className="text-2xl font-bold font-mono">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.sub}</p>
            </CardContent></Card>
          ))}
        </div>

        {/* By Project */}
        <div>
          <h3 className="text-sm font-semibold mb-3">By Project</h3>
          {isLoading ? <Skeleton className="h-40" /> : (
            <div className="border border-border rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b border-border">
                  <tr>
                    {["Project Code", "Project Name", "Department", "Approved", "Committed", "Paid", "Remaining", "Util %", "CAPEX Lines", "Budget Bar"].map((h) => (
                      <th key={h} className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide first:pl-4">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {byProject?.map((p) => (
                    <tr key={p.projectId} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-mono text-xs">{p.projectCode}</td>
                      <td className="px-3 py-3 font-medium">{p.projectName}</td>
                      <td className="px-3 py-3 text-muted-foreground">{p.department}</td>
                      <td className="px-3 py-3 font-mono text-xs">{formatCurrency(p.totalBudget)}</td>
                      <td className="px-3 py-3 font-mono text-xs">{formatCurrency(p.committed)}</td>
                      <td className="px-3 py-3 font-mono text-xs">{formatCurrency(p.paid)}</td>
                      <td className="px-3 py-3 font-mono text-xs">{formatCurrency(p.remaining)}</td>
                      <td className="px-3 py-3 font-mono text-xs">{p.utilizationPercent}%</td>
                      <td className="px-3 py-3 text-center">{p.capexCount}</td>
                      <td className="px-3 py-3 w-32"><BudgetBar committed={p.committed} paid={p.paid} total={p.totalBudget || 1} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
