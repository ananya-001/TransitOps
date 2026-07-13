import React, { useEffect, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { PageHeader, StatusPill } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TRIP_STATUS, can, inr } from "@/lib/constants";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Plus, Play, CheckCheck, XCircle, Trash2, Download } from "lucide-react";

const EMPTY = { source: "", destination: "", vehicle_id: "", driver_id: "", cargo_weight: 5000, planned_distance: 100, start_date: new Date().toISOString().slice(0, 10), end_date: "", revenue: 30000 };

export default function TripsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const editable = can(user, "trips");

  const load = async () => {
    const params = {};
    if (statusFilter !== "all") params.status = statusFilter;
    const [t, v, d] = await Promise.all([
      api.get("/trips", { params }),
      api.get("/vehicles", { params: { status: "available" } }),
      api.get("/drivers", { params: { status: "available" } }),
    ]);
    setItems(t.data); setVehicles(v.data); setDrivers(d.data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [statusFilter]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/trips", form);
      toast.success("Trip created (Draft)");
      setOpen(false); setForm(EMPTY);
      load();
    } catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };

  const action = async (id, kind) => {
    try {
      await api.post(`/trips/${id}/${kind}`);
      toast.success(`Trip ${kind}ed`);
      load();
    } catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this trip?")) return;
    try { await api.delete(`/trips/${id}`); toast.success("Deleted"); load(); }
    catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };

  const vName = (id) => vehicles.find(v => v.id === id)?.registration_number || items.flatMap(t => t.vehicle_reg || []).find(Boolean) || id?.slice(0, 6);
  const dName = (id) => drivers.find(d => d.id === id)?.full_name || id?.slice(0, 6);

  return (
    <div>
      <PageHeader
        title="Trip Management"
        subtitle="Draft → Dispatched → Completed. Enforced business rules keep your fleet safe."
        actions={
          <>
            <Button variant="outline">
  <a href={`${import.meta.env.VITE_BACKEND_URL}/api/export/trips.csv`}>
    <Download className="w-4 h-4 mr-1" /> CSV
  </a>
</Button>
            {editable && <Button onClick={() => { setForm(EMPTY); setOpen(true); }} data-testid="add-trip-btn"><Plus className="w-4 h-4 mr-1" /> New Trip</Button>}
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="p-4 flex items-center gap-3">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {Object.entries(TRIP_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm" data-testid="trips-table">
            <thead className="bg-muted/30 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Trip Code</th>
                <th className="p-3 text-left">Route</th>
                <th className="p-3">Vehicle</th>
                <th className="p-3">Driver</th>
                <th className="p-3 text-right">Cargo (kg)</th>
                <th className="p-3 text-right">Distance (km)</th>
                <th className="p-3 text-right">Revenue</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id} className="border-t border-border hover:bg-muted/30" data-testid={`trip-row-${t.trip_code}`}>
                  <td className="p-3 font-mono text-xs">{t.trip_code}</td>
                  <td className="p-3"><div>{t.source} → {t.destination}</div></td>
                  <td className="p-3 font-mono text-xs">{vName(t.vehicle_id)}</td>
                  <td className="p-3">{dName(t.driver_id)}</td>
                  <td className="p-3 text-right">{t.cargo_weight?.toLocaleString()}</td>
                  <td className="p-3 text-right">{t.planned_distance?.toLocaleString()}</td>
                  <td className="p-3 text-right">{inr(t.revenue)}</td>
                  <td className="p-3"><StatusPill status={t.status} map={TRIP_STATUS} /></td>
                  <td className="p-3 whitespace-nowrap">
                    {editable && t.status === "draft" && <Button size="sm" onClick={() => action(t.id, "dispatch")} data-testid={`dispatch-${t.trip_code}`}><Play className="w-3.5 h-3.5 mr-1" /> Dispatch</Button>}
                    {editable && t.status === "dispatched" && <Button size="sm" variant="secondary" onClick={() => action(t.id, "complete")} data-testid={`complete-${t.trip_code}`}><CheckCheck className="w-3.5 h-3.5 mr-1" /> Complete</Button>}
                    {editable && (t.status === "draft" || t.status === "dispatched") && <Button size="sm" variant="ghost" onClick={() => action(t.id, "cancel")}><XCircle className="w-3.5 h-3.5 text-red-400" /></Button>}
                    {editable && t.status === "draft" && <Button size="sm" variant="ghost" onClick={() => del(t.id)}><Trash2 className="w-3.5 h-3.5 text-red-400" /></Button>}
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">No trips</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>New Trip</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="grid grid-cols-2 gap-3">
            <div><Label>Source</Label><Input required value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} data-testid="trip-source" /></div>
            <div><Label>Destination</Label><Input required value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} data-testid="trip-destination" /></div>
            <div className="col-span-2">
              <Label>Vehicle (available)</Label>
              <Select value={form.vehicle_id} onValueChange={(v) => setForm({ ...form, vehicle_id: v })}>
                <SelectTrigger data-testid="trip-vehicle-select"><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                <SelectContent>
                  {vehicles.map(v => <SelectItem key={v.id} value={v.id}>{v.registration_number} — {v.vehicle_name} ({v.max_load_capacity} kg)</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label>Driver (available)</Label>
              <Select value={form.driver_id} onValueChange={(v) => setForm({ ...form, driver_id: v })}>
                <SelectTrigger data-testid="trip-driver-select"><SelectValue placeholder="Select driver" /></SelectTrigger>
                <SelectContent>
                  {drivers.map(d => <SelectItem key={d.id} value={d.id}>{d.full_name} — {d.license_category}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Cargo Weight (kg)</Label><Input type="number" required value={form.cargo_weight} onChange={(e) => setForm({ ...form, cargo_weight: Number(e.target.value) })} /></div>
            <div><Label>Distance (km)</Label><Input type="number" required value={form.planned_distance} onChange={(e) => setForm({ ...form, planned_distance: Number(e.target.value) })} /></div>
            <div><Label>Start Date</Label><Input type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
            <div><Label>End Date</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
            <div className="col-span-2"><Label>Revenue</Label><Input type="number" value={form.revenue} onChange={(e) => setForm({ ...form, revenue: Number(e.target.value) })} /></div>
            <DialogFooter className="col-span-2"><Button type="submit" data-testid="save-trip-btn">Create Trip</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
