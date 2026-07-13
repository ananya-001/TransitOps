import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";

import { AuthProvider, useAuth } from "./lib/auth.jsx";
import { ThemeProvider } from "./lib/theme.jsx";

import AppShell from "./components/AppShell";

import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import VehiclesPage from "./pages/VehiclesPage";
import DriversPage from "./pages/DriversPage";
import TripsPage from "./pages/TripsPage";
import MaintenancePage from "./pages/MaintenancePage";
import FuelPage from "./pages/FuelPage";
import ExpensesPage from "./pages/ExpensesPage";
import ReportsPage from "./pages/ReportsPage";
import NotificationsPage from "./pages/NotificationsPage";

import { ROLE_NAV } from "./lib/constants";


function Protected({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <AppShell>{children}</AppShell>;
}


function RoleGuard({ module, children }) {
  const { user } = useAuth();

  if (!user) return null;

  const allowed = ROLE_NAV[user.role] || [];

  if (!allowed.includes(module)) {
    return <Navigate to="/" replace />;
  }

  return children;
}


function AppRoutes() {
  return (
    <Routes>

      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/"
        element={
          <Protected>
            <DashboardPage />
          </Protected>
        }
      />

      <Route
        path="/vehicles"
        element={
          <Protected>
            <RoleGuard module="vehicles">
              <VehiclesPage />
            </RoleGuard>
          </Protected>
        }
      />

      <Route
        path="/drivers"
        element={
          <Protected>
            <RoleGuard module="drivers">
              <DriversPage />
            </RoleGuard>
          </Protected>
        }
      />

      <Route
        path="/trips"
        element={
          <Protected>
            <RoleGuard module="trips">
              <TripsPage />
            </RoleGuard>
          </Protected>
        }
      />

      <Route
        path="/maintenance"
        element={
          <Protected>
            <RoleGuard module="maintenance">
              <MaintenancePage />
            </RoleGuard>
          </Protected>
        }
      />

      <Route
        path="/fuel"
        element={
          <Protected>
            <RoleGuard module="fuel">
              <FuelPage />
            </RoleGuard>
          </Protected>
        }
      />

      <Route
        path="/expenses"
        element={
          <Protected>
            <RoleGuard module="expenses">
              <ExpensesPage />
            </RoleGuard>
          </Protected>
        }
      />

      <Route
        path="/reports"
        element={
          <Protected>
            <RoleGuard module="reports">
              <ReportsPage />
            </RoleGuard>
          </Protected>
        }
      />

      <Route
        path="/notifications"
        element={
          <Protected>
            <NotificationsPage />
          </Protected>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />

    </Routes>
  );
}


export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
          <Toaster 
            theme="dark"
            position="top-right"
            richColors
          />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}