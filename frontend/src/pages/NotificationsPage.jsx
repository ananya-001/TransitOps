import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Bell, CheckCheck, AlertTriangle, Truck, Wrench, MapPin } from "lucide-react";
import { toast } from "sonner";

const ICONS = {
  trip_dispatched: MapPin,
  trip_completed: CheckCheck,
  vehicle_in_shop: Wrench,
  license_expiring: AlertTriangle,
  high_maintenance_cost: Truck,
};

export default function NotificationsPage() {
  const [items, setItems] = useState([]);

  const load = async () => {
    const { data } = await api.get("/notifications");
    setItems(data);
  };
  useEffect(() => { load(); }, []);

  const scan = async () => {
    const { data } = await api.post("/notifications/check-alerts");
    toast.success(`Scanned. ${data.created} new alerts.`);
    load();
  };
  const markRead = async (id) => { await api.post(`/notifications/${id}/read`); load(); };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Trip events, license expiries, and maintenance alerts"
        actions={<Button variant="outline" onClick={scan} data-testid="scan-alerts-btn"><Bell className="w-4 h-4 mr-1" /> Scan Alerts</Button>}
      />
      <Card>
        <CardContent className="p-0 divide-y divide-border">
          {items.length === 0 && <div className="p-8 text-center text-muted-foreground">No notifications</div>}
          {items.map((n) => {
            const Icon = ICONS[n.kind] || Bell;
            return (
              <div key={n.id} className={`p-4 flex items-start gap-3 ${!n.read ? "bg-primary/5" : ""}`} data-testid={`notification-${n.id}`}>
                <div className="w-8 h-8 rounded-md border border-border flex items-center justify-center bg-muted/30 shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium">{n.title}</div>
                      <div className="text-sm text-muted-foreground">{n.message}</div>
                    </div>
                    <div className="text-xs text-muted-foreground shrink-0">{new Date(n.created_at).toLocaleString()}</div>
                  </div>
                  {!n.read && <Button size="sm" variant="ghost" className="mt-2" onClick={() => markRead(n.id)}>Mark as read</Button>}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
