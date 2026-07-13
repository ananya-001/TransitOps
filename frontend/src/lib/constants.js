export const ROLE_LABELS = {
  fleet_manager: "Fleet Manager",
  dispatcher: "Dispatcher",
  safety_officer: "Safety Officer",
  financial_analyst: "Financial Analyst",
};

export const VEHICLE_STATUS = {
  available: { label: "Available", cls: "pill-success" },
  on_trip: { label: "On Trip", cls: "pill-info" },
  in_shop: { label: "In Shop", cls: "pill-warning" },
  retired: { label: "Retired", cls: "pill-neutral" },
};

export const DRIVER_STATUS = {
  available: { label: "Available", cls: "pill-success" },
  on_trip: { label: "On Trip", cls: "pill-info" },
  off_duty: { label: "Off Duty", cls: "pill-neutral" },
  suspended: { label: "Suspended", cls: "pill-danger" },
};

export const TRIP_STATUS = {
  draft: { label: "Draft", cls: "pill-neutral" },
  dispatched: { label: "Dispatched", cls: "pill-info" },
  completed: { label: "Completed", cls: "pill-success" },
  cancelled: { label: "Cancelled", cls: "pill-danger" },
};

export const MAINT_STATUS = {
  open: { label: "Open", cls: "pill-warning" },
  closed: { label: "Closed", cls: "pill-success" },
};

// Role -> allowed nav modules
export const ROLE_NAV = {
  fleet_manager: ["dashboard", "vehicles", "drivers", "trips", "maintenance", "fuel", "expenses", "reports", "notifications"],
  dispatcher: ["dashboard", "vehicles", "drivers", "trips", "fuel", "notifications"],
  safety_officer: ["dashboard", "drivers", "trips", "notifications"],
  financial_analyst: ["dashboard", "fuel", "expenses", "reports", "notifications"],
};

export const CAN_CREATE = {
  vehicles: ["fleet_manager"],
  drivers: ["safety_officer"],
  trips: ["dispatcher"],
  maintenance: ["fleet_manager"],
  fuel: ["fleet_manager", "dispatcher"],
  expenses: ["financial_analyst", "fleet_manager"],
};

export function can(user, resource) {
  if (!user) return false;
  return (CAN_CREATE[resource] || []).includes(user.role);
}

export function inr(n) {
  return "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}
