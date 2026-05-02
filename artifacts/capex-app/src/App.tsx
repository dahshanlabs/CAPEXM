import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "./components/layout/app-layout";
import { UserProvider } from "./context/user-context";

import Dashboard from "./pages/dashboard";
import Projects from "./pages/projects";
import ProjectDetail from "./pages/project-detail";
import CapexList from "./pages/capex-list";
import CapexDetail from "./pages/capex-detail";
import BudgetRequests from "./pages/budget-requests";
import BudgetRequestNew from "./pages/budget-request-new";
import BudgetRequestDetail from "./pages/budget-request-detail";
import Reallocations from "./pages/reallocations";
import ReallocationNew from "./pages/reallocation-new";
import ReallocationDetail from "./pages/reallocation-detail";
import PurchaseOrders from "./pages/purchase-orders";
import PurchaseOrderNew from "./pages/purchase-order-new";
import PurchaseOrderDetail from "./pages/purchase-order-detail";
import PaymentRequests from "./pages/payment-requests";
import PaymentRequestDetail from "./pages/payment-request-detail";
import Forecasts from "./pages/forecasts";
import ForecastNew from "./pages/forecast-new";
import ForecastReport from "./pages/forecast-report";
import Users from "./pages/users";
import Approvals from "./pages/approvals";
import Reports from "./pages/reports/index";
import BudgetSummaryReport from "./pages/reports/budget-summary";
import POTrackerReport from "./pages/reports/po-tracker";
import PaymentStatusReport from "./pages/reports/payment-status";
import ReallocationHistoryReport from "./pages/reports/reallocation-history";
import ForecastSummaryReport from "./pages/reports/forecast-summary";
import ApprovalLogReport from "./pages/reports/approval-log";
import ImportBudget from "./pages/import";
import NotFound from "./pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30 * 1000, retry: 1 },
  },
});

function Router() {
  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={Dashboard} />

        <Route path="/projects" component={Projects} />
        <Route path="/projects/:id" component={ProjectDetail} />

        <Route path="/capex" component={CapexList} />
        <Route path="/capex/:id" component={CapexDetail} />

        <Route path="/budget-requests/new" component={BudgetRequestNew} />
        <Route path="/budget-requests/:id" component={BudgetRequestDetail} />
        <Route path="/budget-requests" component={BudgetRequests} />

        <Route path="/reallocations/new" component={ReallocationNew} />
        <Route path="/reallocations/:id" component={ReallocationDetail} />
        <Route path="/reallocations" component={Reallocations} />

        <Route path="/purchase-orders/new" component={PurchaseOrderNew} />
        <Route path="/purchase-orders/:id" component={PurchaseOrderDetail} />
        <Route path="/purchase-orders" component={PurchaseOrders} />

        <Route path="/payment-requests/:id" component={PaymentRequestDetail} />
        <Route path="/payment-requests" component={PaymentRequests} />

        <Route path="/forecasts/report" component={ForecastReport} />
        <Route path="/forecasts/new" component={ForecastNew} />
        <Route path="/forecasts" component={Forecasts} />

        <Route path="/approvals" component={Approvals} />
        <Route path="/users" component={Users} />
        <Route path="/import" component={ImportBudget} />

        <Route path="/reports/budget-summary" component={BudgetSummaryReport} />
        <Route path="/reports/po-tracker" component={POTrackerReport} />
        <Route path="/reports/payment-status" component={PaymentStatusReport} />
        <Route path="/reports/reallocation-history" component={ReallocationHistoryReport} />
        <Route path="/reports/forecast-summary" component={ForecastSummaryReport} />
        <Route path="/reports/approval-log" component={ApprovalLogReport} />
        <Route path="/reports" component={Reports} />

        <Route component={NotFound} />
      </Switch>
    </AppLayout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <UserProvider>
            <Router />
          </UserProvider>
        </WouterRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
