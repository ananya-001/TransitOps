import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { ROLE_LABELS, ROLE_NAV } from "@/lib/constants";
import { LayoutDashboard, Truck, Users, MapPin, Wrench, Fuel, Wallet, BarChart3, Bell, Sun, Moon, LogOut, TrainFront } from "lucide-react";
import { Button } from "@/components/ui/button";

const NAV_ITEMS = [
  { key: "dashboard", to: "/", label: "Dashboard", icon: LayoutDashboard },
  { key: "vehicles", to: "/vehicles", label: "Vehicles", icon: Truck },
  { key: "drivers", to: "/drivers", label: "Drivers", icon: Users },
  { key: "trips", to: "/trips", label: "Trips", icon: MapPin },
  { key: "maintenance", to: "/maintenance", label: "Maintenance", icon: Wrench },
  { key: "fuel", to: "/fuel", label: "Fuel Logs", icon: Fuel },
  { key: "expenses", to: "/expenses", label: "Expenses", icon: Wallet },
  { key: "reports", to: "/reports", label: "Reports", icon: BarChart3 },
  { key: "notifications", to: "/notifications", label: "Notifications", icon: Bell },
];

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const nav = useNavigate();

  const allowed = ROLE_NAV[user?.role] || [];
  const items = NAV_ITEMS.filter((i) => allowed.includes(i.key));

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-border bg-card/40 backdrop-blur-sm flex flex-col" data-testid="app-sidebar">
        <div className="px-5 py-5 border-b border-border flex items-center gap-2">
          <div className="w-9 h-9 rounded-md bg-primary/20 border border-primary/40 flex items-center justify-center">
            <TrainFront className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="font-display font-bold tracking-tight">TransitOps</div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Fleet Command</div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {items.map((it) => (
            <NavLink
              key={it.key}
              to={it.to}
              end={it.to === "/"}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              data-testid={`nav-${it.key}`}
            >
              <it.icon className="w-4 h-4" />
              <span>{it.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-border">
          <div className="mb-2 px-2">
            <div className="text-sm font-medium truncate" data-testid="sidebar-user-name">{user?.name}</div>
            <div className="text-xs text-muted-foreground">{ROLE_LABELS[user?.role] || user?.role}</div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={toggle} data-testid="theme-toggle-btn" className="flex-1">
              {theme === "dark" ? <Sun className="w-4 h-4 mr-1" /> : <Moon className="w-4 h-4 mr-1" />}
              {theme === "dark" ? "Light" : "Dark"}
            </Button>
            <Button variant="outline" size="sm" onClick={async () => { await logout(); nav("/login"); }} data-testid="logout-btn">
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-x-auto">
        <div className="max-w-[1500px] mx-auto p-6 md:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
