import { useState } from "react";
import { useGetQuarterlyForecastReport } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatCompactCurrency } from "@/lib/format";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function ForecastReport() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(String(Math.ceil((new Date().getMonth() + 1) / 3)));
  const { data: report, isLoading } = useGetQuarterlyForecastReport({ year: Number(year), quarter: Number(quarter) });

  const years = ["2023", "2024", "2025", "2026", "2027"];

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Quarterly Forecast Report"
        subtitle="Monthly breakdown by CAPEX line"
        actions={<Link href="/forecasts"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>}
      />
      <div className="p-8 space-y-6">
        <div className="flex gap-3">
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{years.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={quarter} onValueChange={setQuarter}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Q1</SelectItem>
              <SelectItem value="2">Q2</SelectItem>
              <SelectItem value="3">Q3</SelectItem>
              <SelectItem value="4">Q4</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <Skeleton className="h-64" />
        ) : !report ? (
          <div className="text-center py-16 text-muted-foreground">No forecast data available</div>
        ) : (
          <>
            <Card className="border-primary/20">
              <CardContent className="p-5">
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Q{quarter} {year} Total Forecast</p>
                    <p className="text-3xl font-bold font-mono">{formatCompactCurrency(report.totalForecast)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">CAPEX Lines</p>
                    <p className="text-3xl font-bold">{report.byCapex?.length ?? 0}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="border border-border rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b border-border">
                  <tr>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">CAPEX Code</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 1</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 2</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 3</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.byCapex?.map((row) => (
                    <tr key={row.capexId} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-mono text-xs">{row.capexCode}</td>
                      <td className="px-4 py-3 max-w-xs truncate text-muted-foreground">{row.description}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(row.month1)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(row.month2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(row.month3)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatCurrency(row.total)}</td>
                    </tr>
                  ))}
                  <tr className="bg-muted/40 font-semibold">
                    <td colSpan={2} className="px-4 py-3 text-xs">Total</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(report.byCapex?.reduce((s, r) => s + r.month1, 0))}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(report.byCapex?.reduce((s, r) => s + r.month2, 0))}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(report.byCapex?.reduce((s, r) => s + r.month3, 0))}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(report.totalForecast)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
