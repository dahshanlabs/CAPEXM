import { useState } from "react";
import { useListForecasts, useGetQuarterlyForecastReport } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency } from "@/lib/format";
import { Link } from "wouter";
import { Plus, BarChart2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Forecasts() {
  const [yearFilter, setYearFilter] = useState(String(new Date().getFullYear()));
  const [quarterFilter, setQuarterFilter] = useState(String(Math.ceil((new Date().getMonth() + 1) / 3)));
  const { data: forecasts, isLoading } = useListForecasts({ year: Number(yearFilter), quarter: Number(quarterFilter) });
  const { data: report } = useGetQuarterlyForecastReport({ year: Number(yearFilter), quarter: Number(quarterFilter) });

  const years = ["2023", "2024", "2025", "2026", "2027"];

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Forecasts"
        subtitle="Monthly budget consumption forecasts by quarter"
        actions={
          <div className="flex gap-2">
            <Link href="/forecasts/report">
              <Button variant="outline" size="sm" className="gap-1.5"><BarChart2 className="w-3.5 h-3.5" /> Quarterly Report</Button>
            </Link>
            <Link href="/forecasts/new">
              <Button size="sm" className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Submit Forecast</Button>
            </Link>
          </div>
        }
      />
      <div className="p-8 space-y-4">
        <div className="flex gap-3">
          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{years.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={quarterFilter} onValueChange={setQuarterFilter}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Q1</SelectItem>
              <SelectItem value="2">Q2</SelectItem>
              <SelectItem value="3">Q3</SelectItem>
              <SelectItem value="4">Q4</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {report && (
          <Card className="border-primary/20">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Q{quarterFilter} {yearFilter} Total Forecast</p>
                  <p className="text-2xl font-bold font-mono">{formatCurrency(report.totalForecast)}</p>
                </div>
                <p className="text-xs text-muted-foreground">{report.byCapex?.length ?? 0} CAPEX lines</p>
              </div>
            </CardContent>
          </Card>
        )}

        {isLoading ? (
          <div className="space-y-2">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : !forecasts || forecasts.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">No forecasts submitted for this quarter</div>
        ) : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">CAPEX</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Quarter</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 1</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 2</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Month 3</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Total</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Submitted By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {forecasts.map((f) => (
                  <tr key={f.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs">{f.capexCode ?? f.capexId}</td>
                    <td className="px-4 py-3 text-muted-foreground">FY{f.year} Q{f.quarter}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month1)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month2)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month3)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatCurrency(f.totalForecast)}</td>
                    <td className="px-4 py-3"><StatusBadge status={f.status} /></td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{f.submittedByName ?? "-"}</td>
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
