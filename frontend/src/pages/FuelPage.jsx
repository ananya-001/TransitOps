import React, { useEffect, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { can, inr } from "@/lib/constants";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Plus, Trash2, Download } from "lucide-react";

const EMPTY = { vehicle_id: "", date: new Date().toISOString().slice(0, 10), fuel_quantity: 100, cost: 9500, odometer_reading: 0 };

export default function FuelPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const editable = can(user, "fuel");

  const load = async () => {
    const [f, v] = await Promise.all([api.get("/fuel"), api.get("/vehicles")]);
    setItems(f.data); setVehicles(v.data);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/fuel", form); toast.success("Fuel logged"); setOpen(false); setForm(EMPTY); load(); }
    catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };
  const del = async (id) => { if (!window.confirm("Delete?")) return; await api.delete(`/fuel/${id}`); load(); };
  const vName = (id) => vehicles.find(v => v.id === id)?.registration_number || "-";

  return (
    <div>
      <PageHeader
        title="Fuel Management"
        subtitle="Track fuel consumption and monitor efficiency across your fleet"
        actions={
          <>
            <a href={`${import.meta.env.VITE_BACKEND_URL}/api/export/fuel.csv`}>
  <Button variant="outline">
    <Download className="w-4 h-4 mr-1" /> CSV
  </Button>
</a>
            {editable && <Button onClick={() => { setForm(EMPTY); setOpen(true); }} data-testid="add-fuel-btn"><Plus className="w-4 h-4 mr-1" /> Log Fuel</Button>}
          </>
        }
      />
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm" data-testid="fuel-table">
            <thead className="bg-muted/30 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Vehicle</th>
                <th className="p-3">Date</th>
                <th className="p-3 text-right">Quantity (L)</th>
                <th className="p-3 text-right">Cost</th>
                <th className="p-3 text-right">Odometer</th>
                {editable && <th className="p-3">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((f) => (
                <tr key={f.id} className="border-t border-border hover:bg-muted/30">
                  <td className="p-3 font-mono text-xs">{vName(f.vehicle_id)}</td>
                  <td className="p-3">{(f.date || "").slice(0, 10)}</td>
                  <td className="p-3 text-right">{f.fuel_quantity}</td>
                  <td className="p-3 text-right">{inr(f.cost)}</td>
                  <td className="p-3 text-right">{f.odometer_reading?.toLocaleString()}</td>
                  {editable && <td className="p-3"><Button size="sm" variant="ghost" onClick={() => del(f.id)}><Trash2 className="w-3.5 h-3.5 text-red-400" /></Button></td>}
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={editable ? 6 : 5} className="p-8 text-center text-muted-foreground">No fuel logs</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Log Fuel</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label>Vehicle</Label>
              <Select value={form.vehicle_id} onValueChange={(v) => setForm({ ...form, vehicle_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                <SelectContent>
                  {vehicles.map(v => <SelectItem key={v.id} value={v.id}>{v.registration_number}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Date</Label><Input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div><Label>Quantity (L)</Label><Input type="number" required value={form.fuel_quantity} onChange={(e) => setForm({ ...form, fuel_quantity: Number(e.target.value) })} /></div>
              <div><Label>Cost</Label><Input type="number" required value={form.cost} onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })} /></div>
              <div><Label>Odometer</Label><Input type="number" value={form.odometer_reading} onChange={(e) => setForm({ ...form, odometer_reading: Number(e.target.value) })} /></div>
            </div>
            <DialogFooter><Button type="submit" data-testid="save-fuel-btn">Save</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
