import { useState } from "react";
import { useGetQuarterlyForecastReport, useListForecasts } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatCompactCurrency } from "@/lib/format";
import { Link } from "wouter";
import { ArrowLeft, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// ── Helpers ───────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function quarterMonths(quarter: number): [string, string, string] {
  const base = (quarter - 1) * 3;
  return [MONTH_NAMES[base], MONTH_NAMES[base + 1], MONTH_NAMES[base + 2]];
}

const now = new Date();
const currentYear = now.getFullYear();
const currentMonth = now.getMonth(); // 0-indexed
const currentQ = Math.ceil((currentMonth + 1) / 3);

// ── Component ─────────────────────────────────────────────────────────────────

export default function ForecastReport() {
  const [year, setYear] = useState(String(currentYear));
  const yearNum = Number(year);

  // Fetch all 4 quarters for the selected year
  const { data: q1 } = useGetQuarterlyForecastReport({ year: yearNum, quarter: 1 });
  const { data: q2 } = useGetQuarterlyForecastReport({ year: yearNum, quarter: 2 });
  const { data: q3 } = useGetQuarterlyForecastReport({ year: yearNum, quarter: 3 });
  const { data: q4 } = useGetQuarterlyForecastReport({ year: yearNum, quarter: 4 });

  const quarterReports = [
    { q: 1, report: q1 },
    { q: 2, report: q2 },
    { q: 3, report: q3 },
    { q: 4, report: q4 },
  ];

  // Build all CAPEX codes across the year
  const allCapexCodes = Array.from(
    new Set(
      quarterReports.flatMap((qr) => qr.report?.byCapex?.map((r) => r.capexCode) ?? [])
    )
  ).sort();

  // Total by quarter
  const quarterTotals = quarterReports.map((qr) => qr.report?.totalForecast ?? 0);
  const yearTotal = quarterTotals.reduce((s, t) => s + t, 0);

  // Monthly totals for the year (12 values)
  const monthlyTotals = Array.from({ length: 12 }, (_, i) => {
    const q = Math.floor(i / 3) + 1; // 1-4
    const mKey = (["month1", "month2", "month3"] as const)[i % 3];
    const report = quarterReports.find((qr) => qr.q === q)?.report;
    return report?.byCapex?.reduce((s, r) => s + (r[mKey] ?? 0), 0) ?? 0;
  });

  const isRemainingMonth = (monthIdx: number) =>
    yearNum > currentYear || (yearNum === currentYear && monthIdx >= currentMonth);

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Full Year Forecast Report"
        subtitle="Remaining months forecast — all CAPEX lines by quarter"
        actions={
          <div className="flex gap-2">
            <Link href="/forecasts">
              <Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button>
            </Link>
          </div>
        }
      />

      <div className="p-8 space-y-6">

        {/* Year selector */}
        <div className="flex gap-3 items-center">
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground">
            Showing full year forecast · Highlighted months are remaining from today
          </p>
        </div>

        {/* Year summary KPIs */}
        <div className="grid grid-cols-5 gap-3">
          <Card className="col-span-1 border-primary/20">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Full Year {year}</p>
              <p className="text-xl font-bold font-mono mt-1">{formatCompactCurrency(yearTotal)}</p>
            </CardContent>
          </Card>
          {quarterReports.map(({ q, report }) => {
            const isPast = yearNum < currentYear || (yearNum === currentYear && q < currentQ);
            const isCurrent = yearNum === currentYear && q === currentQ;
            return (
              <Card key={q} className={cn(
                "col-span-1",
                isCurrent && "border-primary/40 bg-primary/5",
                isPast && "opacity-60",
              )}>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                    Q{q} {year}
                    {isCurrent && <span className="text-primary text-[10px] font-medium">· Current</span>}
                    {isPast && <span className="text-[10px]">· Past</span>}
                  </p>
                  <p className="text-lg font-bold font-mono mt-1">{formatCompactCurrency(report?.totalForecast ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">{report?.byCapex?.length ?? 0} lines</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* 12-month bar overview */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" /> Monthly Forecast — {year}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-12 gap-1">
              {monthlyTotals.map((val, i) => {
                const isRemaining = isRemainingMonth(i);
                const maxVal = Math.max(...monthlyTotals, 1);
                const pct = Math.max((val / maxVal) * 100, val > 0 ? 4 : 0);
                const qBorder = i % 3 === 0 && i > 0;
                return (
                  <div key={i} className={cn("flex flex-col items-center gap-1", qBorder && "border-l border-border pl-1")}>
                    <div className="w-full h-20 flex items-end">
                      <div
                        className={cn(
                          "w-full rounded-sm transition-all",
                          isRemaining ? "bg-primary/70" : "bg-muted",
                        )}
                        style={{ height: `${pct}%` }}
                        title={`${MONTH_NAMES[i]} ${year}: ${formatCurrency(val)}`}
                      />
                    </div>
                    <p className={cn("text-[10px] font-medium", isRemaining ? "text-primary" : "text-muted-foreground")}>
                      {MONTH_NAMES[i]}
                    </p>
                    <p className="text-[9px] text-muted-foreground">{val > 0 ? formatCompactCurrency(val) : "—"}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-primary/70 inline-block" /> Remaining months</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-muted inline-block" /> Past months</span>
            </div>
          </CardContent>
        </Card>

        {/* Detailed table — all quarters side by side */}
        {quarterReports.map(({ q, report }) => {
          const [m1, m2, m3] = quarterMonths(q);
          const isPast = yearNum < currentYear || (yearNum === currentYear && q < currentQ);
          if (!report?.byCapex?.length) return null;
          return (
            <Card key={q} className={cn(isPast && "opacity-70")}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Q{q} {year} — {m1} / {m2} / {m3}
                  {yearNum === currentYear && q === currentQ && (
                    <span className="ml-2 text-xs text-primary font-normal">Current quarter</span>
                  )}
                  {isPast && <span className="ml-2 text-xs text-muted-foreground font-normal">Past</span>}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 border-b border-border">
                    <tr>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">CAPEX Code</th>
                      <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                      <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">{m1}</th>
                      <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">{m2}</th>
                      <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">{m3}</th>
                      <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">Q Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {report.byCapex?.map((row) => (
                      <tr key={row.capexId} className="hover:bg-muted/30">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold">{row.capexCode}</td>
                        <td className="px-4 py-2.5 max-w-xs truncate text-muted-foreground text-xs">{row.description}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(row.month1)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(row.month2)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(row.month3)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold">{formatCurrency(row.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-border bg-muted/20">
                    <tr>
                      <td colSpan={2} className="px-4 py-2.5 text-xs font-bold">Q{q} Total</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold">{formatCurrency(report.byCapex?.reduce((s, r) => s + r.month1, 0))}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold">{formatCurrency(report.byCapex?.reduce((s, r) => s + r.month2, 0))}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold">{formatCurrency(report.byCapex?.reduce((s, r) => s + r.month3, 0))}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold">{formatCurrency(report.totalForecast)}</td>
                    </tr>
                  </tfoot>
                </table>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
