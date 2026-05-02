import { useState } from "react";
import { useListForecasts, useGetQuarterlyForecastReport } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency, formatCompactCurrency } from "@/lib/format";
import { Link } from "wouter";
import { Plus, BarChart2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

// ── Helpers ───────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function quarterMonths(quarter: number): [string, string, string] {
  const base = (quarter - 1) * 3;
  return [MONTH_NAMES[base], MONTH_NAMES[base + 1], MONTH_NAMES[base + 2]];
}

const now = new Date();
const currentYear = now.getFullYear();
const currentQ = Math.ceil((now.getMonth() + 1) / 3);

// ── Component ─────────────────────────────────────────────────────────────────

export default function Forecasts() {
  const [yearFilter, setYearFilter] = useState(String(currentYear));
  const [quarterFilter, setQuarterFilter] = useState(String(currentQ));

  const { data: forecasts, isLoading } = useListForecasts({
    year: Number(yearFilter),
    quarter: Number(quarterFilter),
  });
  const { data: report } = useGetQuarterlyForecastReport({
    year: Number(yearFilter),
    quarter: Number(quarterFilter),
  });

  const [m1, m2, m3] = quarterMonths(Number(quarterFilter));

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Forecasts"
        subtitle="Expected monthly spend by CAPEX line — remaining quarters of the year"
        actions={
          <div className="flex gap-2">
            <Link href="/forecasts/report">
              <Button variant="outline" size="sm" className="gap-1.5">
                <BarChart2 className="w-3.5 h-3.5" /> Full Year Report
              </Button>
            </Link>
            <Link href="/forecasts/new">
              <Button size="sm" className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Submit Forecast</Button>
            </Link>
          </div>
        }
      />

      <div className="p-8 space-y-4">

        {/* Filters */}
        <div className="flex gap-3 items-center">
          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={quarterFilter} onValueChange={setQuarterFilter}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Q1 — Jan, Feb, Mar</SelectItem>
              <SelectItem value="2">Q2 — Apr, May, Jun</SelectItem>
              <SelectItem value="3">Q3 — Jul, Aug, Sep</SelectItem>
              <SelectItem value="4">Q4 — Oct, Nov, Dec</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Quarter summary card */}
        {report && (
          <Card className="border-primary/20">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">
                    Q{quarterFilter} {yearFilter} Total Forecast ({m1.slice(0,3)} + {m2.slice(0,3)} + {m3.slice(0,3)})
                  </p>
                  <p className="text-2xl font-bold font-mono mt-1">{formatCompactCurrency(report.totalForecast)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">{report.byCapex?.length ?? 0} CAPEX lines</p>
                  <div className="flex gap-4 mt-1 text-xs font-mono text-muted-foreground">
                    <span>{m1.slice(0,3)}: {formatCompactCurrency(report.byCapex?.reduce((s, r) => s + r.month1, 0) ?? 0)}</span>
                    <span>{m2.slice(0,3)}: {formatCompactCurrency(report.byCapex?.reduce((s, r) => s + r.month2, 0) ?? 0)}</span>
                    <span>{m3.slice(0,3)}: {formatCompactCurrency(report.byCapex?.reduce((s, r) => s + r.month3, 0) ?? 0)}</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Table */}
        {isLoading ? (
          <div className="space-y-2">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : !forecasts || forecasts.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <p>No forecasts submitted for Q{quarterFilter} {yearFilter}</p>
            <Link href="/forecasts/new">
              <Button size="sm" className="mt-4 gap-1.5"><Plus className="w-3.5 h-3.5" /> Submit Forecast</Button>
            </Link>
          </div>
        ) : (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">CAPEX Code</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Period</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">{m1}</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">{m2}</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">{m3}</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Quarter Total</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Submitted By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {forecasts.map((f) => (
                  <tr key={f.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{f.capexCode ?? f.capexId}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">Q{f.quarter} {f.year}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month1)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month2)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(f.month3)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{formatCurrency(f.totalForecast)}</td>
                    <td className="px-4 py-3"><StatusBadge status={f.status} /></td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{f.submittedByName ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
              {forecasts.length > 1 && (
                <tfoot className="border-t-2 border-border bg-muted/40">
                  <tr>
                    <td className="px-4 py-3 text-xs font-bold">Total</td>
                    <td />
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold">{formatCurrency(forecasts.reduce((s, f) => s + Number(f.month1), 0))}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold">{formatCurrency(forecasts.reduce((s, f) => s + Number(f.month2), 0))}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold">{formatCurrency(forecasts.reduce((s, f) => s + Number(f.month3), 0))}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold">{formatCurrency(forecasts.reduce((s, f) => s + Number(f.totalForecast), 0))}</td>
                    <td colSpan={2} />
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
