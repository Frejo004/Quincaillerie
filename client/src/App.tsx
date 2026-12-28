import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import Home from "@/pages/Home";
import StockPage from "@/pages/StockPage";
import InventoryPage from "@/pages/InventoryPage";
import SalesPage from "@/pages/SalesPage";
import CashPage from "@/pages/CashPage";
import WorkspaceLayout from "@/components/WorkspaceLayout";
import { useEffect } from "react";
import { toast } from "sonner";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { loginErrorMessage } from "./const";
import { ThemeProvider } from "./contexts/ThemeContext";

function AppRoutes() {
  return <WorkspaceLayout><Switch>
    <Route path="/" component={Home} />
    <Route path="/sales" component={SalesPage} />
    <Route path="/stock" component={StockPage} />
    <Route path="/inventory" component={InventoryPage} />
    <Route path="/cash" component={CashPage} />
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch></WorkspaceLayout>;
}

function App() {
  useEffect(() => {
    const message = loginErrorMessage();
    if (message) toast.error(message);
  }, []);
  return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster/><AppRoutes/></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
export default App;
