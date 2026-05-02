import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  FolderKanban,
  ListChecks,
  ArrowLeftRight,
  ShoppingCart,
  CreditCard,
  TrendingUp,
  Users,
  Bell,
  ChevronRight,
  FileBarChart2,
  ReceiptText,
} from "lucide-react";

const nav = [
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
  { href: "/users", label: "Users", icon: Users },
];

export function Sidebar() {
  const [location] = useLocation();

  return (
    <aside className="flex flex-col w-64 min-h-screen bg-sidebar border-r border-sidebar-border shrink-0">
      <div className="flex items-center gap-2 px-6 py-5 border-b border-sidebar-border">
        <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center">
          <ListChecks className="w-4 h-4 text-primary-foreground" />
        </div>
        <div>
          <p className="text-sm font-semibold text-sidebar-foreground leading-tight">CapEx Control</p>
          <p className="text-xs text-muted-foreground">Budget Management</p>
        </div>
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
