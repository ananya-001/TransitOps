import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, StatusPill } from "@/components/common";
import { VEHICLE_STATUS, TRIP_STATUS, DRIVER_STATUS } from "@/lib/constants";
import { Truck, Users, MapPin, Wrench, TrendingUp, AlertTriangle, CheckCircle2, Activity } from "lucide-react";
import { Bar, BarChart, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { Link } from "react-router-dom";

function Kpi({ label, value, icon: Icon, tone = "default", testId }) {
  const tones = {
    default: "bg-primary/10 border-primary/30 text-primary",
    success: "bg-emerald-500/10 border-emerald-500/30 text-emerald-400",
    warning: "bg-amber-500/10 border-amber-500/30 text-amber-400",
    danger: "bg-red-500/10 border-red-500/30 text-red-400",
  };
  return (
    <Card data-testid={testId}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
            <div className="mt-2 text-3xl font-display font-bold">{value}</div>
          </div>
          <div className={`w-10 h-10 rounded-md border flex items-center justify-center ${tones[tone]}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [recent, setRecent] = useState([]);
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    (async () => {
      const [s, r, n] = await Promise.all([
        api.get("/dashboard/summary"),
        api.get("/dashboard/recent-trips"),
        api.post("/notifications/check-alerts").then(() => api.get("/notifications")),
      ]);
      setSummary(s.data);
      setRecent(r.data);
      setAlerts(n.data.slice(0, 5));
    })();
  }, []);

  if (!summary) return <div className="text-muted-foreground">Loading operational data…</div>;

  const vs = summary.vehicles;
  const vehicleStatusData = [
    { name: "Available", value: vs.available },
    { name: "On Trip", value: vs.on_trip },
    { name: "In Shop", value: vs.in_shop },
    { name: "Retired", value: vs.retired },
  ].filter(d => d.value > 0);

  const tripData = [
    { name: "Draft", count: summary.trips.draft },
    { name: "Dispatched", count: summary.trips.active },
    { name: "Completed", count: summary.trips.completed },
    { name: "Cancelled", count: summary.trips.cancelled },
  ];

  return (
    <div>
      <PageHeader
        title="Operations Dashboard"
        subtitle="Real-time overview of your fleet, drivers, and active trips"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Kpi label="Total Vehicles" value={vs.total} icon={Truck} testId="kpi-total-vehicles" />
        <Kpi label="Available" value={vs.available} icon={CheckCircle2} tone="success" testId="kpi-available" />
        <Kpi label="On Trip" value={vs.on_trip} icon={Activity} tone="default" testId="kpi-on-trip" />
        <Kpi label="In Maintenance" value={vs.in_shop} icon={Wrench} tone="warning" testId="kpi-in-shop" />
        <Kpi label="Active Trips" value={summary.trips.active} icon={MapPin} testId="kpi-active-trips" />
        <Kpi label="Pending Trips" value={summary.trips.draft} icon={AlertTriangle} tone="warning" testId="kpi-pending-trips" />
        <Kpi label="Drivers On Duty" value={summary.drivers.on_duty} icon={Users} testId="kpi-drivers-on-duty" />
        <Kpi label="Fleet Utilization" value={`${summary.fleet_utilization}%`} icon={TrendingUp} tone="success" testId="kpi-fleet-util" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Card className="lg:col-span-2">
          <CardContent className="p-5">
            <h3 className="font-display font-semibold mb-4">Trip Pipeline</h3>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={tripData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" stroke="#9ca3af" fontSize={12} />
                <YAxis stroke="#9ca3af" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
                <Bar dataKey="count" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <h3 className="font-display font-semibold mb-4">Vehicle Status</h3>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={vehicleStatusData} innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value">
                  {vehicleStatusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-semibold">Recent Trips</h3>
              <Link to="/trips" className="text-xs text-primary hover:underline">View all</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="recent-trips-table">
                <thead className="text-left text-xs uppercase tracking-widest text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-2 pr-2">Trip</th>
                    <th className="py-2 pr-2">Route</th>
                    <th className="py-2 pr-2">Vehicle</th>
                    <th className="py-2 pr-2">Driver</th>
                    <th className="py-2 pr-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((t) => (
                    <tr key={t.id} className="border-b border-border/60 hover:bg-muted/40">
                      <td className="py-2 pr-2 font-mono text-xs">{t.trip_code}</td>
                      <td className="py-2 pr-2">{t.source} → {t.destination}</td>
                      <td className="py-2 pr-2">{t.vehicle_reg}</td>
                      <td className="py-2 pr-2">{t.driver_name}</td>
                      <td className="py-2 pr-2"><StatusPill status={t.status} map={TRIP_STATUS} /></td>
                    </tr>
                  ))}
                  {recent.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No trips yet</td></tr>}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <h3 className="font-display font-semibold mb-4">Alerts</h3>
            <div className="space-y-3">
              {alerts.length === 0 && <div className="text-sm text-muted-foreground">All clear ✓</div>}
              {alerts.map((a) => (
                <div key={a.id} className="p-3 rounded-md border border-border bg-muted/30" data-testid={`alert-${a.id}`}>
                  <div className="text-sm font-medium">{a.title}</div>
                  <div className="text-xs text-muted-foreground mt-1">{a.message}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
