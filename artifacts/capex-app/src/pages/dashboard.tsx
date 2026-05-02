import { useGetDashboardSummary, useGetBudgetByProject, useGetRecentActivity, useGetPendingApprovals } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatCompactCurrency, formatPercent, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { TrendingUp, TrendingDown, Clock, DollarSign, BarChart2, AlertTriangle, CheckCircle, ArrowRight } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

function StatCard({ title, value, subtitle, icon: Icon, trend }: {
  title: string; value: string; subtitle?: string; icon: React.ElementType; trend?: "up" | "down" | "neutral";
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{title}</p>
            <p className="text-2xl font-bold text-foreground">{value}</p>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="p-2 bg-primary/10 rounded-md">
            <Icon className="w-4 h-4 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({ year: new Date().getFullYear() });
  const { data: byProject, isLoading: loadingProjects } = useGetBudgetByProject({ year: new Date().getFullYear() });
  const { data: activity, isLoading: loadingActivity } = useGetRecentActivity({ limit: 10 });
  const { data: pending } = useGetPendingApprovals();

  const pendingCount = (pending?.budgetRequests?.length ?? 0) + (pending?.reallocations?.length ?? 0) + (pending?.paymentRequests?.length ?? 0);

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Dashboard"
        subtitle={`FY ${new Date().getFullYear()} — Budget Overview`}
        actions={
          pendingCount > 0 ? (
            <Link href="/approvals">
              <Button variant="outline" size="sm" className="gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-yellow-500" />
                {pendingCount} pending approvals
              </Button>
            </Link>
          ) : undefined
        }
      />

      <div className="p-8 space-y-8">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {loadingSummary ? (
            Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-28" />)
          ) : (
            <>
              <StatCard
                title="Approved Budget"
                value={formatCompactCurrency(summary?.totalApprovedBudget)}
                subtitle={`${summary?.totalCapexLines} CAPEX lines`}
                icon={DollarSign}
              />
              <StatCard
                title="Committed (POs)"
                value={formatCompactCurrency(summary?.totalCommitted)}
                subtitle={`${formatPercent(summary?.utilizationPercent)} utilized`}
                icon={BarChart2}
              />
              <StatCard
                title="Paid"
                value={formatCompactCurrency(summary?.totalPaid)}
                subtitle="Actual spend"
                icon={CheckCircle}
              />
              <StatCard
                title="Remaining"
                value={formatCompactCurrency(summary?.totalRemaining)}
                subtitle="vs committed POs"
                icon={TrendingDown}
              />
            </>
          )}
        </div>

        {/* Overall utilization bar */}
        {!loadingSummary && summary && (
          <Card>
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-medium">Overall Budget Utilization</p>
                <p className="text-sm text-muted-foreground">{formatPercent(summary.utilizationPercent)}</p>
              </div>
              <BudgetBar
                committed={summary.totalCommitted}
                paid={summary.totalPaid}
                total={summary.totalApprovedBudget}
                showLabels
              />
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Budget by Project chart */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">Budget by Project</CardTitle>
                <Link href="/projects">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                    View all <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {loadingProjects ? (
                <Skeleton className="h-48" />
              ) : byProject && byProject.length > 0 ? (
                <div className="space-y-3">
                  {byProject.slice(0, 6).map((p) => (
                    <div key={p.projectId}>
                      <div className="flex justify-between text-xs mb-1">
                        <Link href={`/projects/${p.projectId}`} className="font-medium hover:text-primary transition-colors">
                          [{p.projectCode}] {p.projectName}
                        </Link>
                        <span className="text-muted-foreground">
                          {formatCompactCurrency(p.committed)} / {formatCompactCurrency(p.totalBudget)}
                        </span>
                      </div>
                      <BudgetBar committed={p.committed} paid={p.paid} total={p.totalBudget} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">No projects yet</p>
              )}
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingActivity ? (
                <div className="space-y-2">
                  {Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}
                </div>
              ) : activity && activity.length > 0 ? (
                <div className="space-y-2">
                  {activity.map((item) => (
                    <div key={item.id} className="flex items-start gap-3 py-2 border-b border-border last:border-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-foreground">{item.description}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-muted-foreground">{item.userName}</span>
                          <span className="text-xs text-muted-foreground">·</span>
                          <span className="text-xs text-muted-foreground">{formatDate(item.createdAt?.toString())}</span>
                        </div>
                      </div>
                      {item.amount != null && (
                        <span className="text-xs font-mono text-foreground shrink-0">{formatCompactCurrency(item.amount)}</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">No activity yet</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Pending Approvals */}
        {pending && pendingCount > 0 && (
          <Card className="border-yellow-500/30">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-yellow-500" />
                  Pending Approvals
                </CardTitle>
                <Link href="/approvals">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                    View all <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="p-3 rounded-md bg-muted/50">
                  <p className="text-2xl font-bold text-foreground">{pending.budgetRequests.length}</p>
                  <p className="text-xs text-muted-foreground">Budget Requests</p>
                </div>
                <div className="p-3 rounded-md bg-muted/50">
                  <p className="text-2xl font-bold text-foreground">{pending.reallocations.length}</p>
                  <p className="text-xs text-muted-foreground">Reallocations</p>
                </div>
                <div className="p-3 rounded-md bg-muted/50">
                  <p className="text-2xl font-bold text-foreground">{pending.paymentRequests.length}</p>
                  <p className="text-xs text-muted-foreground">Payments</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
