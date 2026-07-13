import React, { useEffect, useState } from "react";
import { api, formatApiError } from "@/lib/api";
import { PageHeader, StatusPill } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DRIVER_STATUS, can } from "@/lib/constants";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Plus, Search, Pencil, Trash2, AlertTriangle, Download } from "lucide-react";

const EMPTY = { full_name: "", license_number: "", license_category: "HMV", license_expiry: "", contact_number: "", safety_score: 90, status: "available" };

function daysUntil(dateStr) {
  const d = new Date(dateStr);
  return Math.ceil((d - new Date()) / (1000 * 60 * 60 * 24));
}

export default function DriversPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const editable = can(user, "drivers");

  const load = async () => {
    const params = {};
    if (q) params.q = q;
    if (statusFilter !== "all") params.status = statusFilter;
    const { data } = await api.get("/drivers", { params });
    setItems(data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q, statusFilter]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (editing) await api.put(`/drivers/${editing.id}`, form);
      else await api.post("/drivers", form);
      toast.success(editing ? "Driver updated" : "Driver created");
      setOpen(false); setEditing(null); setForm(EMPTY);
      load();
    } catch (err) {
      toast.error(formatApiError(err?.response?.data?.detail));
    }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this driver?")) return;
    try { await api.delete(`/drivers/${id}`); toast.success("Deleted"); load(); }
    catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };

  return (
    <div>
      <PageHeader
        title="Driver Management"
        subtitle="Track licenses, safety scores, and duty status"
        actions={
          <>
            <Button variant="outline" asChild><a href="http://localhost:8000/api/export/drivers.csv"><Download className="w-4 h-4 mr-1" /> CSV</a></Button>
            {editable && <Button onClick={() => { setEditing(null); setForm(EMPTY); setOpen(true); }} data-testid="add-driver-btn"><Plus className="w-4 h-4 mr-1" /> Add Driver</Button>}
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search name / license" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} data-testid="drivers-search" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {Object.entries(DRIVER_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm" data-testid="drivers-table">
            <thead className="bg-muted/30 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Name</th>
                <th className="p-3 text-left">License #</th>
                <th className="p-3">Category</th>
                <th className="p-3">Expiry</th>
                <th className="p-3 text-right">Safety Score</th>
                <th className="p-3">Contact</th>
                <th className="p-3">Status</th>
                {editable && <th className="p-3">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((d) => {
                const days = daysUntil(d.license_expiry);
                const expWarn = days <= 30;
                const expired = days < 0;
                return (
                  <tr key={d.id} className="border-t border-border hover:bg-muted/30">
                    <td className="p-3 font-medium">{d.full_name}</td>
                    <td className="p-3 font-mono text-xs">{d.license_number}</td>
                    <td className="p-3">{d.license_category}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        {(d.license_expiry || "").slice(0, 10)}
                        {expired && <span className="pill pill-danger">Expired</span>}
                        {!expired && expWarn && <span className="pill pill-warning"><AlertTriangle className="w-3 h-3" /> {days}d</span>}
                      </div>
                    </td>
                    <td className="p-3 text-right">{d.safety_score}</td>
                    <td className="p-3">{d.contact_number}</td>
                    <td className="p-3"><StatusPill status={d.status} map={DRIVER_STATUS} /></td>
                    {editable && (
                      <td className="p-3 whitespace-nowrap">
                        <Button size="sm" variant="ghost" onClick={() => { setEditing(d); setForm({ ...d, license_expiry: d.license_expiry?.slice(0, 10) }); setOpen(true); }}><Pencil className="w-3.5 h-3.5" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => del(d.id)}><Trash2 className="w-3.5 h-3.5 text-red-400" /></Button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {items.length === 0 && <tr><td colSpan={editable ? 8 : 7} className="p-8 text-center text-muted-foreground">No drivers</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? "Edit Driver" : "Add Driver"}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Label>Full Name</Label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} data-testid="driver-name-input" /></div>
            <div><Label>License Number</Label><Input required value={form.license_number} onChange={(e) => setForm({ ...form, license_number: e.target.value })} /></div>
            <div>
              <Label>License Category</Label>
              <Select value={form.license_category} onValueChange={(v) => setForm({ ...form, license_category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="LMV">LMV</SelectItem>
                  <SelectItem value="HMV">HMV</SelectItem>
                  <SelectItem value="HGV">HGV</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>License Expiry</Label><Input type="date" required value={form.license_expiry} onChange={(e) => setForm({ ...form, license_expiry: e.target.value })} /></div>
            <div><Label>Contact</Label><Input required value={form.contact_number} onChange={(e) => setForm({ ...form, contact_number: e.target.value })} /></div>
            <div><Label>Safety Score</Label><Input type="number" min={0} max={100} value={form.safety_score} onChange={(e) => setForm({ ...form, safety_score: Number(e.target.value) })} /></div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(DRIVER_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="col-span-2"><Button type="submit" data-testid="save-driver-btn">{editing ? "Update" : "Create"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
