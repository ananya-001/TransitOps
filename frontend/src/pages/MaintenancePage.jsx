import React, { useEffect, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { PageHeader, StatusPill } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MAINT_STATUS, can, inr } from "@/lib/constants";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Plus, CheckCheck, Trash2, Download } from "lucide-react";

const EMPTY = { vehicle_id: "", service_type: "Oil Change", description: "", date: new Date().toISOString().slice(0, 10), cost: 5000 };

export default function MaintenancePage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const editable = can(user, "maintenance");

  const load = async () => {
    const [m, v] = await Promise.all([
      api.get("/maintenance"),
      api.get("/vehicles"),
    ]);
    setItems(m.data); setVehicles(v.data);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/maintenance", form); toast.success("Maintenance created; vehicle moved to In Shop"); setOpen(false); setForm(EMPTY); load(); }
    catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };
  const close = async (id) => {
    try { await api.post(`/maintenance/${id}/close`); toast.success("Closed; vehicle available"); load(); }
    catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };
  const del = async (id) => { if (!window.confirm("Delete?")) return; await api.delete(`/maintenance/${id}`); load(); };

  const vName = (id) => vehicles.find(v => v.id === id)?.registration_number || "-";

  return (
    <div>
      <PageHeader
        title="Maintenance Management"
        subtitle="Track servicing, repairs, and downtime with automatic vehicle status updates"
        actions={
          <>
            <a href={`${import.meta.env.VITE_BACKEND_URL}/api/export/maintenance.csv`}>
  <Button variant="outline">
    <Download className="w-4 h-4 mr-1" /> CSV
  </Button>
</a>
            {editable && <Button onClick={() => { setForm(EMPTY); setOpen(true); }} data-testid="add-maintenance-btn"><Plus className="w-4 h-4 mr-1" /> New Record</Button>}
          </>
        }
      />
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm" data-testid="maintenance-table">
            <thead className="bg-muted/30 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Code</th>
                <th className="p-3 text-left">Vehicle</th>
                <th className="p-3">Service</th>
                <th className="p-3">Description</th>
                <th className="p-3">Date</th>
                <th className="p-3 text-right">Cost</th>
                <th className="p-3">Status</th>
                {editable && <th className="p-3">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <tr key={m.id} className="border-t border-border hover:bg-muted/30">
                  <td className="p-3 font-mono text-xs">{m.maintenance_code}</td>
                  <td className="p-3 font-mono text-xs">{vName(m.vehicle_id)}</td>
                  <td className="p-3">{m.service_type}</td>
                  <td className="p-3 text-muted-foreground">{m.description}</td>
                  <td className="p-3">{(m.date || "").slice(0, 10)}</td>
                  <td className="p-3 text-right">{inr(m.cost)}</td>
                  <td className="p-3"><StatusPill status={m.status} map={MAINT_STATUS} /></td>
                  {editable && (
                    <td className="p-3 whitespace-nowrap">
                      {m.status === "open" && <Button size="sm" onClick={() => close(m.id)} data-testid={`close-maintenance-${m.maintenance_code}`}><CheckCheck className="w-3.5 h-3.5 mr-1" /> Close</Button>}
                      <Button size="sm" variant="ghost" onClick={() => del(m.id)}><Trash2 className="w-3.5 h-3.5 text-red-400" /></Button>
                    </td>
                  )}
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={editable ? 8 : 7} className="p-8 text-center text-muted-foreground">No maintenance records</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Maintenance</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label>Vehicle</Label>
              <Select value={form.vehicle_id} onValueChange={(v) => setForm({ ...form, vehicle_id: v })}>
                <SelectTrigger data-testid="maintenance-vehicle-select"><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                <SelectContent>
                  {vehicles.filter(v => v.status !== "on_trip" && v.status !== "retired").map(v => (
                    <SelectItem key={v.id} value={v.id}>{v.registration_number} — {v.vehicle_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Service Type</Label>
              <Select value={form.service_type} onValueChange={(v) => setForm({ ...form, service_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Oil Change">Oil Change</SelectItem>
                  <SelectItem value="Tire Replacement">Tire Replacement</SelectItem>
                  <SelectItem value="Engine Overhaul">Engine Overhaul</SelectItem>
                  <SelectItem value="Brake Service">Brake Service</SelectItem>
                  <SelectItem value="AC Service">AC Service</SelectItem>
                  <SelectItem value="Body Work">Body Work</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Date</Label><Input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div><Label>Cost</Label><Input type="number" required value={form.cost} onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })} /></div>
            </div>
            <DialogFooter><Button type="submit" data-testid="save-maintenance-btn">Create</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
