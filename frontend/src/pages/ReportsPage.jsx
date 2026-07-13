import React, { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { inr } from "@/lib/constants";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from "recharts";
import { Download, FileDown } from "lucide-react";
import { toast } from "sonner";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function ReportsPage() {
  const [data, setData] = useState(null);
  const reportRef = useRef(null);
  useEffect(() => { (async () => { const { data } = await api.get("/reports/summary"); setData(data); })(); }, []);

  if (!data) return <div className="text-muted-foreground">Crunching numbers…</div>;
  const t = data.totals;

  const exportPDF = () => {
    // Simple print-to-PDF approach
    toast.message("Opening print dialog — choose 'Save as PDF' for a full report");
    window.print();
  };

  return (
    <div ref={reportRef}>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Fleet performance, fuel efficiency, cost analysis and vehicle ROI"
        actions={
          <>
            <Button variant="outline" onClick={exportPDF} data-testid="export-pdf-btn"><FileDown className="w-4 h-4 mr-1" /> PDF</Button>
            <Button variant="outline" asChild data-testid="export-report-csv"><a href={`${import.meta.env.REACT_APP_BACKEND_URL}/api/export/expenses.csv`}><Download className="w-4 h-4 mr-1" /> Expenses CSV</a></Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Fuel Cost</div><div className="text-2xl font-display font-bold mt-2">{inr(t.fuel_cost)}</div></CardContent></Card>
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Maintenance Cost</div><div className="text-2xl font-display font-bold mt-2">{inr(t.maintenance_cost)}</div></CardContent></Card>
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Operational Cost</div><div className="text-2xl font-display font-bold mt-2">{inr(t.operational_cost)}</div></CardContent></Card>
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Revenue (Completed)</div><div className="text-2xl font-display font-bold mt-2 text-emerald-400">{inr(t.revenue)}</div></CardContent></Card>
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Distance (km)</div><div className="text-2xl font-display font-bold mt-2">{t.distance.toLocaleString()}</div></CardContent></Card>
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Fuel Efficiency</div><div className="text-2xl font-display font-bold mt-2">{t.fuel_efficiency} km/L</div></CardContent></Card>
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Profit</div><div className={`text-2xl font-display font-bold mt-2 ${t.revenue - t.operational_cost >= 0 ? "text-emerald-400" : "text-red-400"}`}>{inr(t.revenue - t.operational_cost)}</div></CardContent></Card>
        <Card><CardContent className="p-5"><div className="text-xs uppercase tracking-widest text-muted-foreground">Vehicles Reported</div><div className="text-2xl font-display font-bold mt-2">{data.per_vehicle.length}</div></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <Card>
          <CardContent className="p-5">
            <h3 className="font-display font-semibold mb-4">Monthly Cost vs Revenue</h3>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={data.monthly_trend}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="month" stroke="#9ca3af" fontSize={11} />
                <YAxis stroke="#9ca3af" fontSize={11} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
                <Legend />
                <Line type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2} />
                <Line type="monotone" dataKey="fuel" stroke="#3b82f6" strokeWidth={2} />
                <Line type="monotone" dataKey="maintenance" stroke="#f59e0b" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <h3 className="font-display font-semibold mb-4">Expense Breakdown</h3>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={data.expense_by_type} innerRadius={60} outerRadius={100} dataKey="value" paddingAngle={2}>
                  {data.expense_by_type.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-6">
        <CardContent className="p-5">
          <h3 className="font-display font-semibold mb-4">Vehicle ROI</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.per_vehicle} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis type="number" stroke="#9ca3af" fontSize={11} />
              <YAxis dataKey="registration_number" type="category" stroke="#9ca3af" fontSize={11} width={110} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
              <Bar dataKey="roi_percent" fill="#10b981" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Vehicle</th>
                <th className="p-3 text-right">Fuel Cost</th>
                <th className="p-3 text-right">Maintenance</th>
                <th className="p-3 text-right">Distance (km)</th>
                <th className="p-3 text-right">Efficiency (km/L)</th>
                <th className="p-3 text-right">Revenue</th>
                <th className="p-3 text-right">ROI %</th>
              </tr>
            </thead>
            <tbody>
              {data.per_vehicle.map(v => (
                <tr key={v.vehicle_id} className="border-t border-border hover:bg-muted/30">
                  <td className="p-3 font-mono">{v.registration_number}</td>
                  <td className="p-3 text-right">{inr(v.fuel_cost)}</td>
                  <td className="p-3 text-right">{inr(v.maintenance_cost)}</td>
                  <td className="p-3 text-right">{v.distance.toLocaleString()}</td>
                  <td className="p-3 text-right">{v.fuel_efficiency}</td>
                  <td className="p-3 text-right">{inr(v.revenue)}</td>
                  <td className={`p-3 text-right font-semibold ${v.roi_percent >= 0 ? "text-emerald-400" : "text-red-400"}`}>{v.roi_percent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
