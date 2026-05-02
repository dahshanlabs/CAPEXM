import { useState } from "react";
import { Link } from "wouter";
import { useListForecasts, useGetQuarterlyForecastReport } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowLeft, FileSpreadsheet, FileText } from "lucide-react";
import { exportToExcel, exportToPDF, formatMoney } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";

const YEARS = ["2024", "2025", "2026", "2027"];

export default function ForecastSummaryReport() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(String(Math.ceil((new Date().getMonth() + 1) / 3)));
  const { data: forecasts, isLoading } = useListForecasts({ year: Number(year), quarter: Number(quarter) });
  const { data: report } = useGetQuarterlyForecastReport({ year: Number(year), quarter: Number(quarter) });
  const { toast } = useToast();

  const totalForecast = forecasts?.reduce((s, f) => s + Number(f.totalForecast), 0) ?? 0;
  const totalM1 = forecasts?.reduce((s, f) => s + Number(f.month1), 0) ?? 0;
  const totalM2 = forecasts?.reduce((s, f) => s + Number(f.month2), 0) ?? 0;
  const totalM3 = forecasts?.reduce((s, f) => s + Number(f.month3), 0) ?? 0;

  const rows = forecasts?.map((f) => ({
    capexCode: f.capexCode ?? String(f.capexId),
    year: String(f.year),
    quarter: `Q${f.quarter}`,
    month1: formatMoney(f.month1),
    month2: formatMoney(f.month2),
    month3: formatMoney(f.month3),
    totalForecast: formatMoney(f.totalForecast),
    status: f.status.toUpperCase(),
    submittedByName: f.submittedByName ?? "-",
    submittedAt: formatDate(f.submittedAt?.toString()),
    notes: f.notes ?? "-",
  })) ?? [];

  const cols = [
    { header: "CAPEX Code", key: "capexCode", dataKey: "capexCode", width: 22 },
    { header: "Year", key: "year", dataKey: "year", width: 12 },
    { header: "Quarter", key: "quarter", dataKey: "quarter", width: 12 },
    { header: "Month 1", key: "month1", dataKey: "month1", width: 20 },
    { header: "Month 2", key: "month2", dataKey: "month2", width: 20 },
    { header: "Month 3", key: "month3", dataKey: "month3", width: 20 },
    { header: "Total Forecast", key: "totalForecast", dataKey: "totalForecast", width: 22 },
    { header: "Status", key: "status", dataKey: "status", width: 16 },
    { header: "Submitted By", key: "submittedByName", dataKey: "submittedByName", width: 22 },
    { header: "Submitted At", key: "submittedAt", dataKey: "submittedAt", width: 20 },
  ];

  function doExcelExport() {
    exportToExcel(
      [
        { name: `Q${quarter} ${year} Forecasts`, columns: cols.map(c => ({ header: c.header, key: c.key, width: c.width })), rows },
        ...(report?.byCapex ? [{
          name: "By CAPEX Summary",
          columns: [
            { header: "CAPEX Code", key: "capexCode", width: 22 },
            { header: "Description", key: "description", width: 35 },
            { header: "Month 1", key: "month1", width: 20 },
            { header: "Month 2", key: "month2", width: 20 },
            { header: "Month 3", key: "month3", width: 20 },
            { header: "Total", key: "total", width: 20 },
          ],
          rows: report.byCapex.map(r => ({
            capexCode: r.capexCode,
            description: r.description,
            month1: formatMoney(r.month1),
            month2: formatMoney(r.month2),
            month3: formatMoney(r.month3),
            total: formatMoney(r.total),
          })),
        }] : []),
        {
          name: "Summary",
          columns: [{ header: "Metric", key: "metric", width: 30 }, { header: "Value", key: "value", width: 20 }],
          rows: [
            { metric: "Year", value: year },
            { metric: "Quarter", value: `Q${quarter}` },
            { metric: "Total Forecast", value: formatMoney(totalForecast) },
            { metric: "Month 1 Total", value: formatMoney(totalM1) },
            { metric: "Month 2 Total", value: formatMoney(totalM2) },
            { metric: "Month 3 Total", value: formatMoney(totalM3) },
            { metric: "CAPEX Lines", value: String(forecasts?.length ?? 0) },
            { metric: "Generated", value: new Date().toLocaleString() },
          ],
        },
      ],
      `Forecast-Q${quarter}-${year}`
    );
    toast({ title: "Excel report downloaded" });
  }

  function doPDFExport() {
    const sections = [
      { columns: cols.map(c => ({ header: c.header, dataKey: c.dataKey, width: c.width })), rows },
    ];
    if (report?.byCapex) {
      sections.push({
        columns: [
          { header: "CAPEX Code", dataKey: "capexCode", width: 25 },
          { header: "Description", dataKey: "description", width: 55 },
          { header: "Month 1", dataKey: "month1", width: 28 },
          { header: "Month 2", dataKey: "month2", width: 28 },
          { header: "Month 3", dataKey: "month3", width: 28 },
          { header: "Total", dataKey: "total", width: 28 },
        ],
        rows: report.byCapex.map(r => ({
          capexCode: r.capexCode,
          description: r.description,
          month1: formatMoney(r.month1),
          month2: formatMoney(r.month2),
          month3: formatMoney(r.month3),
          total: formatMoney(r.total),
        })),
      });
    }
    exportToPDF(sections, {
      title: "Forecast Report",
      subtitle: `FY${year} Q${quarter}`,
      filename: `Forecast-Q${quarter}-${year}`,
      meta: [
        { label: "Quarter", value: `Q${quarter} ${year}` },
        { label: "Total Forecast", value: formatMoney(totalForecast) },
        { label: "Month 1", value: formatMoney(totalM1) },
        { label: "Month 2", value: formatMoney(totalM2) },
        { label: "Month 3", value: formatMoney(totalM3) },
      ],
    });
    toast({ title: "PDF report downloaded" });
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Forecast Summary Report"
        subtitle="Quarterly forecasts with monthly breakdown"
        actions={
          <div className="flex items-center gap-2">
            <Link href="/reports"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Reports</Button></Link>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="w-24 h-8"><SelectValue /></SelectTrigger>
              <SelectContent>{YEARS.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={quarter} onValueChange={setQuarter}>
              <SelectTrigger className="w-20 h-8"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Q1</SelectItem>
                <SelectItem value="2">Q2</SelectItem>
                <SelectItem value="3">Q3</SelectItem>
                <SelectItem value="4">Q4</SelectItem>
              </SelectContent>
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
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: `Q${quarter} ${year} Total`, value: formatCurrency(totalForecast) },
            { label: "Month 1", value: formatCurrency(totalM1) },
            { label: "Month 2", value: formatCurrency(totalM2) },
            { label: "Month 3", value: formatCurrency(totalM3) },
          ].map((s) => (
            <Card key={s.label}><CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{s.label}</p>
              <p className="text-xl font-bold font-mono">{s.value}</p>
            </CardContent></Card>
          ))}
        </div>

        {isLoading ? <Skeleton className="h-64" /> : !forecasts || forecasts.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">No forecasts for Q{quarter} {year}</div>
        ) : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  {["CAPEX Code", "Month 1", "Month 2", "Month 3", "Total Forecast", "Status", "Submitted By", "Submitted At"].map(h => (
                    <th key={h} className="text-left px-3 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide first:pl-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {forecasts.map((f) => (
                  <tr key={f.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono text-xs">{f.capexCode ?? f.capexId}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{formatCurrency(f.month1)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{formatCurrency(f.month2)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{formatCurrency(f.month3)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold">{formatCurrency(f.totalForecast)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={f.status} /></td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{f.submittedByName ?? "-"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{formatDate(f.submittedAt?.toString())}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-border bg-muted/20">
                <tr>
                  <td className="px-4 py-2.5 text-xs font-semibold">Total</td>
                  <td className="px-3 py-2.5 font-mono text-xs font-bold">{formatCurrency(totalM1)}</td>
                  <td className="px-3 py-2.5 font-mono text-xs font-bold">{formatCurrency(totalM2)}</td>
                  <td className="px-3 py-2.5 font-mono text-xs font-bold">{formatCurrency(totalM3)}</td>
                  <td className="px-3 py-2.5 font-mono text-xs font-bold">{formatCurrency(totalForecast)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
