import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, FolderKanban, ListChecks, ArrowLeftRight,
  ShoppingCart, CreditCard, TrendingUp, Users, Bell,
  ChevronRight, FileBarChart2, ReceiptText, FileUp,
  Activity, Settings2,
} from "lucide-react";
import { useActiveUser } from "@/context/user-context";
import { useListUsers } from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/projects", label: "Projects", icon: FolderKanban },
      { href: "/capex", label: "CAPEX Items", icon: ListChecks },
    ],
  },
  {
    label: "Workflow",
    items: [
      { href: "/budget-requests", label: "Budget Requests", icon: ReceiptText },
      { href: "/reallocations", label: "Reallocations", icon: ArrowLeftRight },
      { href: "/purchase-orders", label: "Purchase Orders", icon: ShoppingCart },
      { href: "/payment-requests", label: "Payments", icon: CreditCard },
      { href: "/forecasts", label: "Forecasts", icon: TrendingUp },
      { href: "/approvals", label: "Approvals", icon: Bell },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/reports", label: "Reports", icon: FileBarChart2 },
      { href: "/import", label: "Import Budget", icon: FileUp },
      { href: "/users", label: "Users", icon: Users },
    ],
  },
];

const DEPT_NAV = [
  { href: "/capex", label: "Budget Lines", icon: ListChecks },
];

function roleBadgeColor(role: string) {
  if (role === "budget_controller") return "bg-blue-500/20 text-blue-300";
  if (role === "owner") return "bg-violet-500/20 text-violet-300";
  if (role === "finance") return "bg-emerald-500/20 text-emerald-300";
  if (role === "department") return "bg-amber-500/20 text-amber-300";
  return "bg-white/10 text-white/50";
}

function roleLabel(role: string) {
  if (role === "budget_controller") return "Budget Controller";
  if (role === "owner") return "Owner / Admin";
  if (role === "finance") return "Finance";
  if (role === "department") return "Department";
  return role;
}

export function Sidebar() {
  const [location] = useLocation();
  const { activeUser, setActiveUser, isDepartment } = useActiveUser();
  const { data: users } = useListUsers();

  return (
    <aside className="flex flex-col w-64 min-h-screen bg-sidebar border-r border-sidebar-border shrink-0">

      {/* Brand */}
      <div className="px-5 py-5 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shrink-0 shadow-lg shadow-blue-900/40">
            <Activity className="w-4.5 h-4.5 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-sidebar-foreground tracking-tight leading-tight">CapEx Control</p>
            <p className="text-[10px] text-sidebar-foreground/40 mt-0.5 font-medium">Budget Management</p>
          </div>
        </div>
      </div>

      {/* User switcher */}
      <div className="px-3 py-3 border-b border-sidebar-border">
        <p className="text-[9px] font-semibold text-sidebar-foreground/35 uppercase tracking-widest mb-2 px-1">Viewing as</p>
        <Select
          value={activeUser ? String(activeUser.id) : ""}
          onValueChange={(v) => {
            const user = users?.find((u) => String(u.id) === v);
            if (user) setActiveUser({ id: user.id, name: user.name, role: user.role, department: user.department ?? null });
          }}
        >
          <SelectTrigger className="h-9 text-xs border-sidebar-border bg-sidebar-accent/40 text-sidebar-foreground hover:bg-sidebar-accent transition-colors">
            <SelectValue placeholder="Select user..." />
          </SelectTrigger>
          <SelectContent>
            {users?.map((u) => (
              <SelectItem key={u.id} value={String(u.id)}>
                <div className="flex items-center gap-2">
                  <span>{u.name}</span>
                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium", roleBadgeColor(u.role))}>
                    {roleLabel(u.role)}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {activeUser && (
          <div className="mt-2 px-1 flex items-center gap-1.5 flex-wrap">
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-semibold", roleBadgeColor(activeUser.role))}>
              {roleLabel(activeUser.role)}
            </span>
            {activeUser.department && (
              <span className="text-[10px] text-sidebar-foreground/40">{activeUser.department}</span>
            )}
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-3 overflow-y-auto space-y-5">
        {isDepartment ? (
          <div className="space-y-0.5">
            {DEPT_NAV.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? location === "/" : location.startsWith(href);
              return (
                <NavItem key={href} href={href} label={label} icon={Icon} active={active} />
              );
            })}
          </div>
        ) : (
          NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="text-[9px] font-semibold text-sidebar-foreground/35 uppercase tracking-widest mb-1.5 px-2">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map(({ href, label, icon: Icon }) => {
                  const active = href === "/" ? location === "/" : location.startsWith(href);
                  return <NavItem key={href} href={href} label={label} icon={Icon} active={active} />;
                })}
              </div>
            </div>
          ))
        )}
      </nav>

      {/* Footer / Author */}
      <div className="px-4 py-4 border-t border-sidebar-border space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
            AA
          </div>
          <div>
            <p className="text-[11px] font-semibold text-sidebar-foreground/80 leading-tight">Abdullah Aldahshan</p>
            <p className="text-[9px] text-sidebar-foreground/35">System Author</p>
          </div>
        </div>
        <p className="text-[9px] text-sidebar-foreground/25 pl-0.5">
          CAPEX &amp; OPEX Platform · FY {new Date().getFullYear()}
        </p>
      </div>
    </aside>
  );
}

function NavItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: React.ElementType; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-all duration-150 no-underline group",
        active
          ? "bg-blue-600 text-white shadow-md shadow-blue-900/30"
          : "text-sidebar-foreground/60 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
      )}
    >
      <Icon className={cn("w-3.5 h-3.5 shrink-0 transition-transform", active ? "" : "group-hover:scale-110")} />
      <span className="flex-1">{label}</span>
      {active && <ChevronRight className="w-3 h-3 opacity-70" />}
    </Link>
  );
}
