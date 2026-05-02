import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, FolderKanban, ListChecks, ArrowLeftRight,
  ShoppingCart, CreditCard, TrendingUp, Users, Bell,
  ChevronRight, FileBarChart2, ReceiptText, ChevronDown, FileUp,
} from "lucide-react";
import { useActiveUser } from "@/context/user-context";
import { useListUsers } from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const FULL_NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/capex", label: "CAPEX Items", icon: ListChecks },
  { href: "/budget-requests", label: "Budget Requests", icon: ReceiptText },
  { href: "/reallocations", label: "Reallocations", icon: ArrowLeftRight },
  { href: "/purchase-orders", label: "Purchase Orders", icon: ShoppingCart },
  { href: "/payment-requests", label: "Payments", icon: CreditCard },
  { href: "/forecasts", label: "Forecasts", icon: TrendingUp },
  { href: "/approvals", label: "Approvals", icon: Bell },
  { href: "/reports", label: "Reports", icon: FileBarChart2 },
  { href: "/import", label: "Import Budget", icon: FileUp },
  { href: "/users", label: "Users", icon: Users },
];

// Department role only sees CAPEX items (to submit asset requests) and their own requests
const DEPT_NAV = [
  { href: "/capex", label: "Budget Lines", icon: ListChecks },
];

function roleBadgeColor(role: string) {
  if (role === "budget_controller") return "bg-blue-500/15 text-blue-600";
  if (role === "owner") return "bg-purple-500/15 text-purple-600";
  if (role === "finance") return "bg-emerald-500/15 text-emerald-600";
  if (role === "department") return "bg-amber-500/15 text-amber-600";
  return "bg-muted text-muted-foreground";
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

  const nav = isDepartment ? DEPT_NAV : FULL_NAV;

  return (
    <aside className="flex flex-col w-64 min-h-screen bg-sidebar border-r border-sidebar-border shrink-0">
      <div className="flex items-center gap-2 px-6 py-5 border-b border-sidebar-border">
        <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center shrink-0">
          <ListChecks className="w-4 h-4 text-primary-foreground" />
        </div>
        <div>
          <p className="text-sm font-semibold text-sidebar-foreground leading-tight">CapEx Control</p>
          <p className="text-xs text-muted-foreground">Budget Management</p>
        </div>
      </div>

      {/* Active user switcher */}
      <div className="px-3 py-3 border-b border-sidebar-border bg-sidebar/60">
        <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1.5 px-1">Viewing as</p>
        <Select
          value={activeUser ? String(activeUser.id) : ""}
          onValueChange={(v) => {
            const user = users?.find((u) => String(u.id) === v);
            if (user) setActiveUser({ id: user.id, name: user.name, role: user.role, department: user.department ?? null });
          }}
        >
          <SelectTrigger className="h-9 text-xs border-sidebar-border bg-sidebar">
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
          <div className="mt-1.5 px-1 flex items-center gap-1.5">
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium", roleBadgeColor(activeUser.role))}>
              {roleLabel(activeUser.role)}
            </span>
            {activeUser.department && (
              <span className="text-[10px] text-muted-foreground">{activeUser.department}</span>
            )}
          </div>
        )}
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {nav.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? location === "/" : location.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors no-underline",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
              {active && <ChevronRight className="w-3 h-3 ml-auto opacity-60" />}
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-sidebar-border">
        <p className="text-xs text-muted-foreground">CAPEX &amp; OPEX Platform</p>
        <p className="text-xs text-muted-foreground/60">FY {new Date().getFullYear()}</p>
      </div>
    </aside>
  );
}
