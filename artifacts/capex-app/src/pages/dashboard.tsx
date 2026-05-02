import {
  useGetDashboardSummary,
  useGetBudgetByProject,
  useGetRecentActivity,
  useGetPendingApprovals,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  formatCompactCurrency,
  formatPercent,
  formatDate,
} from "@/lib/format";
import { BudgetBar } from "@/components/budget-bar";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import {
  DollarSign,
  BarChart2,
  CheckCircle2,
  TrendingDown,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Clock,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ElementType;
  accent: string;
  iconBg: string;
  trend?: string;
}

function StatCard({ title, value, subtitle, icon: Icon, accent, iconBg, trend }: StatCardProps) {
  return (
    <Card className={cn("relative overflow-hidden border-border/60 hover:shadow-md transition-shadow duration-200")}>
      <div className={cn("absolute inset-x-0 top-0 h-0.5", accent)} />
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 flex-1 min-w-0">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">{title}</p>
            <p className="text-2xl font-black text-foreground tracking-tight">{value}</p>
            {subtitle && (
              <p className="text-[11px] text-muted-foreground">{subtitle}</p>
            )}
            {trend && (
              <div className="flex items-center gap-1">
                <ArrowUpRight className="w-3 h-3 text-green-500" />
                <span className="text-[10px] text-green-500 font-medium">{trend}</span>
              </div>
            )}
          </div>
          <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", iconBg)}>
            <Icon className="w-4.5 h-4.5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ActivityDot({ action }: { action?: string }) {
  const color =
    action === "approved" ? "bg-green-500" :
    action === "rejected" ? "bg-red-500" :
    action === "paid" ? "bg-emerald-500" :
    action === "created" ? "bg-blue-500" :
    "bg-primary/60";
  return <div className={cn("w-2 h-2 rounded-full shrink-0 mt-1.5", color)} />;
}

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({ year: new Date().getFullYear() });
  const { data: byProject, isLoading: loadingProjects } = useGetBudgetByProject({ year: new Date().getFullYear() });
  const { data: activity, isLoading: loadingActivity } = useGetRecentActivity({ limit: 10 });
  const { data: pending } = useGetPendingApprovals();

  const pendingCount =
    (pending?.budgetRequests?.length ?? 0) +
    (pending?.reallocations?.length ?? 0) +
    (pending?.paymentRequests?.length ?? 0);

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Dashboard"
        subtitle={`FY ${new Date().getFullYear()} — Budget Overview`}
        badge={
          pendingCount > 0 ? (
            <Badge className="bg-yellow-500/15 text-yellow-600 border border-yellow-500/30 text-[10px] font-semibold gap-1 px-2 py-0.5">
              <AlertTriangle className="w-2.5 h-2.5" />
              {pendingCount} pending
            </Badge>
          ) : undefined
        }
        actions={
          pendingCount > 0 ? (
            <Link href="/approvals">
              <Button size="sm" variant="outline" className="gap-1.5 h-8 text-xs border-yellow-500/30 text-yellow-600 hover:bg-yellow-500/10">
                <AlertTriangle className="w-3.5 h-3.5" />
                Review approvals
              </Button>
            </Link>
          ) : undefined
        }
      />

      <div className="p-8 space-y-7">

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {loadingSummary ? (
            Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)
          ) : (
            <>
              <StatCard
                title="Approved Budget"
                value={formatCompactCurrency(summary?.totalApprovedBudget)}
                subtitle={`${summary?.totalCapexLines ?? 0} CAPEX lines`}
                icon={DollarSign}
                accent="bg-gradient-to-r from-blue-500 to-blue-600"
                iconBg="bg-blue-500/10 text-blue-500"
              />
              <StatCard
                title="Committed (POs)"
                value={formatCompactCurrency(summary?.totalCommitted)}
                subtitle={`${formatPercent(summary?.utilizationPercent)} utilised`}
                icon={BarChart2}
                accent="bg-gradient-to-r from-violet-500 to-violet-600"
                iconBg="bg-violet-500/10 text-violet-500"
              />
              <StatCard
                title="Paid"
                value={formatCompactCurrency(summary?.totalPaid)}
                subtitle="Actual spend to date"
                icon={CheckCircle2}
                accent="bg-gradient-to-r from-emerald-500 to-emerald-600"
                iconBg="bg-emerald-500/10 text-emerald-500"
              />
              <StatCard
                title="Remaining"
                value={formatCompactCurrency(summary?.totalRemaining)}
                subtitle="vs committed POs"
                icon={TrendingDown}
                accent="bg-gradient-to-r from-orange-400 to-orange-500"
                iconBg="bg-orange-500/10 text-orange-500"
              />
            </>
          )}
        </div>

        {/* Utilisation bar */}
        {!loadingSummary && summary && (
          <Card className="border-border/60">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-muted-foreground" />
                  <p className="text-xs font-semibold text-foreground">Overall Budget Utilisation</p>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm bg-primary/30" />
                    Committed {formatPercent(summary.utilizationPercent)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm bg-primary" />
                    Paid {formatPercent(summary.totalPaid && summary.totalApprovedBudget ? (summary.totalPaid / summary.totalApprovedBudget) * 100 : 0)}
                  </span>
                </div>
              </div>
              <BudgetBar
                committed={summary.totalCommitted}
                paid={summary.totalPaid}
                total={summary.totalApprovedBudget}
              />
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

          {/* Budget by Project */}
          <Card className="lg:col-span-3 border-border/60">
            <CardHeader className="pb-3 pt-5 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold">Budget by Project</CardTitle>
                <Link href="/projects">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground">
                    View all <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {loadingProjects ? (
                <div className="space-y-4">
                  {Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}
                </div>
              ) : byProject && byProject.length > 0 ? (
                <div className="space-y-4">
                  {byProject.slice(0, 6).map((p) => (
                    <div key={p.projectId} className="group">
                      <div className="flex justify-between items-end text-xs mb-1.5">
                        <Link
                          href={`/projects/${p.projectId}`}
                          className="font-medium text-foreground hover:text-primary transition-colors truncate max-w-[200px]"
                        >
                          {p.projectName}
                        </Link>
                        <span className="text-muted-foreground font-mono ml-2 shrink-0">
                          {formatCompactCurrency(p.committed)} / {formatCompactCurrency(p.totalBudget)}
                        </span>
                      </div>
                      <BudgetBar committed={p.committed} paid={p.paid} total={p.totalBudget} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 text-muted-foreground">
                  <Layers className="w-8 h-8 mx-auto mb-2 opacity-20" />
                  <p className="text-sm">No projects yet</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card className="lg:col-span-2 border-border/60">
            <CardHeader className="pb-3 pt-5 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold">Recent Activity</CardTitle>
                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {loadingActivity ? (
                <div className="space-y-3">
                  {Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-12" />)}
                </div>
              ) : activity && activity.length > 0 ? (
                <div className="space-y-1">
                  {activity.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start gap-2.5 py-2.5 border-b border-border/50 last:border-0 group"
                    >
                      <ActivityDot action={item.action ?? ""} />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-foreground leading-snug line-clamp-2">{item.description}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] font-medium text-muted-foreground/70">{item.userName}</span>
                          <span className="text-[10px] text-muted-foreground/40">·</span>
                          <span className="text-[10px] text-muted-foreground/50">{formatDate(item.createdAt?.toString())}</span>
                        </div>
                      </div>
                      {item.amount != null && (
                        <span className="text-[10px] font-mono font-semibold text-foreground/80 shrink-0 pt-0.5">
                          {formatCompactCurrency(item.amount)}
                        </span>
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
          <Card className="border-yellow-500/25 bg-yellow-500/[0.03]">
            <CardHeader className="pb-3 pt-5 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-yellow-500/15 flex items-center justify-center">
                    <AlertTriangle className="w-3.5 h-3.5 text-yellow-500" />
                  </div>
                  Pending Approvals
                </CardTitle>
                <Link href="/approvals">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-yellow-600 hover:text-yellow-500 hover:bg-yellow-500/10">
                    Review <ArrowRight className="w-3 h-3" />
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Budget Requests", value: pending.budgetRequests.length, href: "/budget-requests" },
                  { label: "Reallocations", value: pending.reallocations.length, href: "/reallocations" },
                  { label: "Payments", value: pending.paymentRequests.length, href: "/payment-requests" },
                ].map(({ label, value, href }) => (
                  <Link key={label} href={href}>
                    <div className="p-3 rounded-xl bg-background border border-border/60 hover:border-yellow-500/40 hover:bg-yellow-500/5 transition-all cursor-pointer text-center group">
                      <p className={cn("text-2xl font-black tabular-nums", value > 0 ? "text-yellow-500" : "text-muted-foreground")}>{value}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5 group-hover:text-foreground transition-colors">{label}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
