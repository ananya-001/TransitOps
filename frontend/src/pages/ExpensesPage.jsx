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

const TYPES = { fuel: "Fuel", maintenance: "Maintenance", toll: "Toll", repair: "Repairs", misc: "Miscellaneous" };
const EMPTY = { vehicle_id: "", expense_type: "toll", amount: 500, date: new Date().toISOString().slice(0, 10), description: "" };

export default function ExpensesPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const editable = can(user, "expenses");

  const load = async () => {
    const params = {};
    if (typeFilter !== "all") params.expense_type = typeFilter;
    const [e, v] = await Promise.all([api.get("/expenses", { params }), api.get("/vehicles")]);
    setItems(e.data); setVehicles(v.data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [typeFilter]);

  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/expenses", form); toast.success("Expense added"); setOpen(false); setForm(EMPTY); load(); }
    catch (err) { toast.error(formatApiError(err?.response?.data?.detail)); }
  };
  const del = async (id) => { if (!window.confirm("Delete?")) return; await api.delete(`/expenses/${id}`); load(); };
  const vName = (id) => vehicles.find(v => v.id === id)?.registration_number || "-";

  const total = items.reduce((s, x) => s + (x.amount || 0), 0);

  return (
    <div>
      <PageHeader
        title="Expense Management"
        subtitle="Track all operational expenses in one place"
        actions={
          <>
            <Button variant="outline" asChild><a href={`${import.meta.env.REACT_APP_BACKEND_URL}/api/export/expenses.csv`}><Download className="w-4 h-4 mr-1" /> CSV</a></Button>
            {editable && <Button onClick={() => { setForm(EMPTY); setOpen(true); }} data-testid="add-expense-btn"><Plus className="w-4 h-4 mr-1" /> New Expense</Button>}
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="p-4 flex items-center justify-between gap-3">
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {Object.entries(TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="text-right">
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Total</div>
            <div className="text-2xl font-display font-bold">{inr(total)}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm" data-testid="expenses-table">
            <thead className="bg-muted/30 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Date</th>
                <th className="p-3">Vehicle</th>
                <th className="p-3">Type</th>
                <th className="p-3 text-left">Description</th>
                <th className="p-3 text-right">Amount</th>
                {editable && <th className="p-3">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id} className="border-t border-border hover:bg-muted/30">
                  <td className="p-3">{(e.date || "").slice(0, 10)}</td>
                  <td className="p-3 font-mono text-xs">{vName(e.vehicle_id)}</td>
                  <td className="p-3"><span className="pill pill-neutral">{TYPES[e.expense_type] || e.expense_type}</span></td>
                  <td className="p-3 text-muted-foreground">{e.description}</td>
                  <td className="p-3 text-right">{inr(e.amount)}</td>
                  {editable && <td className="p-3"><Button size="sm" variant="ghost" onClick={() => del(e.id)}><Trash2 className="w-3.5 h-3.5 text-red-400" /></Button></td>}
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={editable ? 6 : 5} className="p-8 text-center text-muted-foreground">No expenses</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Expense</DialogTitle></DialogHeader>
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
              <div>
                <Label>Type</Label>
                <Select value={form.expense_type} onValueChange={(v) => setForm({ ...form, expense_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Amount</Label><Input type="number" required value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} /></div>
              <div><Label>Date</Label><Input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            </div>
            <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <DialogFooter><Button type="submit" data-testid="save-expense-btn">Save</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
