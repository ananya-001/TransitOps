import React, { useEffect, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { PageHeader, StatusPill } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { VEHICLE_STATUS, can, inr } from "@/lib/constants";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Plus, Search, Download, Pencil, Trash2 } from "lucide-react";

const EMPTY = { registration_number: "", vehicle_name: "", vehicle_model: "", vehicle_type: "truck", max_load_capacity: 10000, odometer_reading: 0, acquisition_cost: 1000000, status: "available", region: "North" };

export default function VehiclesPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [open, setOpen] = useState(false);
  console.log("Open state =", open);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const editable = can(user, "vehicles");

  const load = async () => {
    const params = {};
    if (q) params.q = q;
    if (statusFilter !== "all") params.status = statusFilter;
    if (regionFilter !== "all") params.region = regionFilter;
    if (typeFilter !== "all") params.vtype = typeFilter;
    const { data } = await api.get("/vehicles", { params });
    setItems(data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q, statusFilter, regionFilter, typeFilter]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (editing) await api.put(`/vehicles/${editing.id}`, form);
      else await api.post("/vehicles", form);
      toast.success(editing ? "Vehicle updated" : "Vehicle created");
      setOpen(false); setEditing(null); setForm(EMPTY);
      load();
    } catch (err) {
      toast.error(formatApiError(err?.response?.data?.detail));
    }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this vehicle?")) return;
    try { await api.delete(`/vehicles/${id}`); toast.success("Deleted"); load(); }
    catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };

  const startEdit = (v) => { setEditing(v); setForm(v); setOpen(true); };
  const startCreate = () => { setEditing(null); setForm(EMPTY); setOpen(true); };

  return (
    <div>
      <PageHeader
        title="Vehicle Registry"
        subtitle="Manage your entire fleet lifecycle from procurement to retirement"
        actions={
          <>
            <Button variant="outline" asChild data-testid="export-vehicles-btn">
              <a href={`${import.meta.env.VITE_BACKEND_URL}/api/export/vehicles.csv`}>
                <Download className="w-4 h-4 mr-1" /> CSV
             </a>
            </Button>
            {editable && (
              <Button
  onClick={startCreate}
  data-testid="add-vehicle-btn"
>
  <Plus className="w-4 h-4 mr-1" /> Add Vehicle
</Button>
            )}
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search reg number / name" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} data-testid="vehicles-search-input" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40" data-testid="vehicles-status-filter"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {Object.entries(VEHICLE_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="truck">Truck</SelectItem>
              <SelectItem value="trailer">Trailer</SelectItem>
              <SelectItem value="container">Container</SelectItem>
              <SelectItem value="van">Van</SelectItem>
            </SelectContent>
          </Select>
          <Select value={regionFilter} onValueChange={setRegionFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Region" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Regions</SelectItem>
              <SelectItem value="North">North</SelectItem>
              <SelectItem value="South">South</SelectItem>
              <SelectItem value="East">East</SelectItem>
              <SelectItem value="West">West</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm" data-testid="vehicles-table">
            <thead className="bg-muted/30 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Reg #</th>
                <th className="p-3 text-left">Name / Model</th>
                <th className="p-3 text-left">Type</th>
                <th className="p-3 text-right">Capacity (kg)</th>
                <th className="p-3 text-right">Odometer</th>
                <th className="p-3 text-right">Acquisition</th>
                <th className="p-3">Region</th>
                <th className="p-3">Status</th>
                {editable && <th className="p-3">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((v) => (
                <tr key={v.id} className="border-t border-border hover:bg-muted/30" data-testid={`vehicle-row-${v.registration_number}`}>
                  <td className="p-3 font-mono">{v.registration_number}</td>
                  <td className="p-3"><div className="font-medium">{v.vehicle_name}</div><div className="text-xs text-muted-foreground">{v.vehicle_model}</div></td>
                  <td className="p-3 capitalize">{v.vehicle_type}</td>
                  <td className="p-3 text-right">{v.max_load_capacity?.toLocaleString()}</td>
                  <td className="p-3 text-right">{v.odometer_reading?.toLocaleString()}</td>
                  <td className="p-3 text-right">{inr(v.acquisition_cost)}</td>
                  <td className="p-3">{v.region}</td>
                  <td className="p-3"><StatusPill status={v.status} map={VEHICLE_STATUS} /></td>
                  {editable && (
                    <td className="p-3 whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => startEdit(v)} data-testid={`edit-vehicle-${v.registration_number}`}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => del(v.id)} data-testid={`delete-vehicle-${v.registration_number}`}><Trash2 className="w-3.5 h-3.5 text-red-400" /></Button>
                    </td>
                  )}
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={editable ? 9 : 8} className="p-8 text-center text-muted-foreground">No vehicles found</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="vehicle-dialog" className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Vehicle" : "Add Vehicle"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label>Registration Number</Label>
              <Input required value={form.registration_number} onChange={(e) => setForm({ ...form, registration_number: e.target.value })} data-testid="vehicle-reg-input" />
            </div>
            <div><Label>Name</Label><Input required value={form.vehicle_name} onChange={(e) => setForm({ ...form, vehicle_name: e.target.value })} /></div>
            <div><Label>Model</Label><Input required value={form.vehicle_model} onChange={(e) => setForm({ ...form, vehicle_model: e.target.value })} /></div>
            <div>
              <Label>Type</Label>
              <Select value={form.vehicle_type} onValueChange={(v) => setForm({ ...form, vehicle_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="truck">Truck</SelectItem>
                  <SelectItem value="trailer">Trailer</SelectItem>
                  <SelectItem value="container">Container</SelectItem>
                  <SelectItem value="van">Van</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Region</Label>
              <Select value={form.region} onValueChange={(v) => setForm({ ...form, region: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="North">North</SelectItem>
                  <SelectItem value="South">South</SelectItem>
                  <SelectItem value="East">East</SelectItem>
                  <SelectItem value="West">West</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Max Load (kg)</Label><Input type="number" required value={form.max_load_capacity} onChange={(e) => setForm({ ...form, max_load_capacity: Number(e.target.value) })} /></div>
            <div><Label>Odometer</Label><Input type="number" value={form.odometer_reading} onChange={(e) => setForm({ ...form, odometer_reading: Number(e.target.value) })} /></div>
            <div><Label>Acquisition Cost</Label><Input type="number" required value={form.acquisition_cost} onChange={(e) => setForm({ ...form, acquisition_cost: Number(e.target.value) })} /></div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(VEHICLE_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="col-span-2">
              <Button type="submit" data-testid="save-vehicle-btn">{editing ? "Update" : "Create"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
