from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import uuid
import bcrypt
import jwt
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Query
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict

# ---------------- Setup ----------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_ALGORITHM = "HS256"

def get_jwt_secret():
    return os.environ["JWT_SECRET"]

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))

def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id, "email": email, "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
        "type": "access"
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

def now_iso():
    return datetime.now(timezone.utc).isoformat()

# ---------------- Models ----------------
ROLES = ["fleet_manager", "dispatcher", "safety_officer", "financial_analyst"]

class LoginBody(BaseModel):
    email: EmailStr
    password: str

class ForgotBody(BaseModel):
    email: EmailStr

class ResetBody(BaseModel):
    token: str
    new_password: str

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str

class VehicleIn(BaseModel):
    registration_number: str
    vehicle_name: str
    vehicle_model: str
    vehicle_type: str
    max_load_capacity: float
    odometer_reading: float = 0
    acquisition_cost: float
    status: Literal["available", "on_trip", "in_shop", "retired"] = "available"
    region: Optional[str] = "North"

class DriverIn(BaseModel):
    full_name: str
    license_number: str
    license_category: str
    license_expiry: str  # ISO date
    contact_number: str
    safety_score: float = 90
    status: Literal["available", "on_trip", "off_duty", "suspended"] = "available"

class TripIn(BaseModel):
    source: str
    destination: str
    vehicle_id: str
    driver_id: str
    cargo_weight: float
    planned_distance: float
    start_date: str
    end_date: Optional[str] = None
    revenue: Optional[float] = 0

class MaintenanceIn(BaseModel):
    vehicle_id: str
    service_type: str
    description: str
    date: str
    cost: float

class FuelIn(BaseModel):
    vehicle_id: str
    date: str
    fuel_quantity: float
    cost: float
    odometer_reading: float

class ExpenseIn(BaseModel):
    vehicle_id: Optional[str] = None
    expense_type: Literal["fuel", "maintenance", "toll", "repair", "misc"]
    amount: float
    date: str
    description: str = ""

# ---------------- App ----------------
app = FastAPI(title="TransitOps API")
api_router = APIRouter(prefix="/api")

# ---------------- Auth Dep ----------------
async def get_current_user(request: Request):
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise HTTPException(401, "User not found")
        user.pop("_id", None)
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

def require_roles(*allowed):
    async def _dep(user=Depends(get_current_user)):
        if user["role"] not in allowed:
            raise HTTPException(403, f"Requires one of roles: {allowed}")
        return user
    return _dep

# ---------------- Notifications helper ----------------
async def notify(kind: str, title: str, message: str, roles: Optional[list] = None, meta: dict = None):
    doc = {
        "id": str(uuid.uuid4()),
        "kind": kind,
        "title": title,
        "message": message,
        "roles": roles or [],
        "meta": meta or {},
        "read": False,
        "created_at": now_iso(),
    }
    await db.notifications.insert_one(doc)

# ---------------- Auth Endpoints ----------------
@api_router.post("/auth/login")
async def login(body: LoginBody, response: Response):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = create_access_token(user["id"], user["email"], user["role"])
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax", max_age=43200, path="/")
    return {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"], "token": token}

@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api_router.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]}

@api_router.post("/auth/forgot-password")
async def forgot_password(body: ForgotBody):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user:
        return {"ok": True, "message": "If email exists, a token has been generated."}
    token = secrets.token_urlsafe(32)
    await db.password_reset_tokens.insert_one({
        "token": token,
        "user_id": user["id"],
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
        "used": False,
    })
    # For demo: return token in response
    return {"ok": True, "reset_token": token, "message": "Use this token to reset password (demo mode)."}

@api_router.post("/auth/reset-password")
async def reset_password(body: ResetBody):
    rec = await db.password_reset_tokens.find_one({"token": body.token, "used": False})
    if not rec:
        raise HTTPException(400, "Invalid or used token")
    if datetime.fromisoformat(rec["expires_at"]) < datetime.now(timezone.utc):
        raise HTTPException(400, "Token expired")
    await db.users.update_one({"id": rec["user_id"]}, {"$set": {"password_hash": hash_password(body.new_password)}})
    await db.password_reset_tokens.update_one({"token": body.token}, {"$set": {"used": True}})
    return {"ok": True}

# ---------------- Vehicles ----------------
def clean(doc):
    if doc:
        doc.pop("_id", None)
    return doc

@api_router.get("/vehicles")
async def list_vehicles(status: Optional[str] = None, vtype: Optional[str] = None,
                         region: Optional[str] = None, q: Optional[str] = None,
                         user=Depends(get_current_user)):
    query = {}
    if status: query["status"] = status
    if vtype: query["vehicle_type"] = vtype
    if region: query["region"] = region
    if q:
        query["$or"] = [
            {"registration_number": {"$regex": q, "$options": "i"}},
            {"vehicle_name": {"$regex": q, "$options": "i"}},
        ]
    items = await db.vehicles.find(query).to_list(1000)
    return [clean(i) for i in items]

@api_router.post("/vehicles")
async def create_vehicle(body: VehicleIn, user=Depends(require_roles("fleet_manager"))):
    existing = await db.vehicles.find_one({"registration_number": body.registration_number.upper()})
    if existing:
        raise HTTPException(400, "Registration number must be unique")
    doc = body.model_dump()
    doc["registration_number"] = doc["registration_number"].upper()
    doc["id"] = str(uuid.uuid4())
    doc["created_at"] = now_iso()
    await db.vehicles.insert_one(doc)
    return clean(doc)

@api_router.get("/vehicles/{vid}")
async def get_vehicle(vid: str, user=Depends(get_current_user)):
    v = await db.vehicles.find_one({"id": vid})
    if not v: raise HTTPException(404, "Not found")
    return clean(v)

@api_router.put("/vehicles/{vid}")
async def update_vehicle(vid: str, body: VehicleIn, user=Depends(require_roles("fleet_manager"))):
    doc = body.model_dump()
    doc["registration_number"] = doc["registration_number"].upper()
    existing = await db.vehicles.find_one({"registration_number": doc["registration_number"], "id": {"$ne": vid}})
    if existing:
        raise HTTPException(400, "Registration number must be unique")
    await db.vehicles.update_one({"id": vid}, {"$set": doc})
    return {"ok": True}

@api_router.delete("/vehicles/{vid}")
async def delete_vehicle(vid: str, user=Depends(require_roles("fleet_manager"))):
    await db.vehicles.delete_one({"id": vid})
    return {"ok": True}

# ---------------- Drivers ----------------
@api_router.get("/drivers")
async def list_drivers(status: Optional[str] = None, q: Optional[str] = None, user=Depends(get_current_user)):
    query = {}
    if status: query["status"] = status
    if q:
        query["$or"] = [
            {"full_name": {"$regex": q, "$options": "i"}},
            {"license_number": {"$regex": q, "$options": "i"}},
        ]
    items = await db.drivers.find(query).to_list(1000)
    return [clean(i) for i in items]

@api_router.post("/drivers")
async def create_driver(body: DriverIn, user=Depends(require_roles("safety_officer"))):
    doc = body.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["created_at"] = now_iso()
    await db.drivers.insert_one(doc)
    return clean(doc)

@api_router.get("/drivers/{did}")
async def get_driver(did: str, user=Depends(get_current_user)):
    d = await db.drivers.find_one({"id": did})
    if not d: raise HTTPException(404, "Not found")
    return clean(d)

@api_router.put("/drivers/{did}")
async def update_driver(did: str, body: DriverIn, user=Depends(require_roles("safety_officer"))):
    await db.drivers.update_one({"id": did}, {"$set": body.model_dump()})
    return {"ok": True}

@api_router.delete("/drivers/{did}")
async def delete_driver(did: str, user=Depends(require_roles("safety_officer"))):
    await db.drivers.delete_one({"id": did})
    return {"ok": True}

@api_router.get("/drivers/{did}/history")
async def driver_history(did: str, user=Depends(get_current_user)):
    trips = await db.trips.find({"driver_id": did}).to_list(500)
    return [clean(t) for t in trips]

# ---------------- Trips ----------------
async def validate_trip_assignment(vehicle_id, driver_id, cargo_weight):
    v = await db.vehicles.find_one({"id": vehicle_id})
    if not v: raise HTTPException(400, "Vehicle not found")
    d = await db.drivers.find_one({"id": driver_id})
    if not d: raise HTTPException(400, "Driver not found")
    if v["status"] == "retired": raise HTTPException(400, "Retired vehicles cannot be assigned")
    if v["status"] == "in_shop": raise HTTPException(400, "Vehicle is in shop and cannot be assigned")
    if v["status"] == "on_trip": raise HTTPException(400, "Vehicle already On Trip")
    if v["status"] != "available": raise HTTPException(400, "Vehicle must be Available")
    if d["status"] == "suspended": raise HTTPException(400, "Suspended drivers cannot be assigned")
    if d["status"] == "on_trip": raise HTTPException(400, "Driver already On Trip")
    if d["status"] != "available": raise HTTPException(400, "Driver must be Available")
    if datetime.fromisoformat(d["license_expiry"]).date() < datetime.now(timezone.utc).date():
        raise HTTPException(400, "Driver license expired")
    if cargo_weight > v["max_load_capacity"]:
        raise HTTPException(400, f"Cargo weight exceeds vehicle capacity ({v['max_load_capacity']} kg)")
    return v, d

@api_router.get("/trips")
async def list_trips(status: Optional[str] = None, user=Depends(get_current_user)):
    query = {}
    if status: query["status"] = status
    items = await db.trips.find(query).sort("created_at", -1).to_list(1000)
    return [clean(i) for i in items]

@api_router.post("/trips")
async def create_trip(body: TripIn, user=Depends(require_roles("dispatcher"))):
    doc = body.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["trip_code"] = f"TRP-{doc['id'][:8].upper()}"
    doc["status"] = "draft"
    doc["created_at"] = now_iso()
    doc["created_by"] = user["id"]
    await db.trips.insert_one(doc)
    return clean(doc)

@api_router.post("/trips/{tid}/dispatch")
async def dispatch_trip(tid: str, user=Depends(require_roles("dispatcher"))):
    t = await db.trips.find_one({"id": tid})
    if not t: raise HTTPException(404, "Trip not found")
    if t["status"] != "draft": raise HTTPException(400, "Only draft trips can be dispatched")
    v, d = await validate_trip_assignment(t["vehicle_id"], t["driver_id"], t["cargo_weight"])
    await db.trips.update_one({"id": tid}, {"$set": {"status": "dispatched", "dispatched_at": now_iso()}})
    await db.vehicles.update_one({"id": v["id"]}, {"$set": {"status": "on_trip"}})
    await db.drivers.update_one({"id": d["id"]}, {"$set": {"status": "on_trip"}})
    await notify("trip_dispatched", "Trip Dispatched", f"Trip {t['trip_code']} dispatched to {t['destination']}", roles=["dispatcher", "fleet_manager"], meta={"trip_id": tid})
    return {"ok": True}

@api_router.post("/trips/{tid}/complete")
async def complete_trip(tid: str, user=Depends(require_roles("dispatcher"))):
    t = await db.trips.find_one({"id": tid})
    if not t: raise HTTPException(404, "Not found")
    if t["status"] != "dispatched": raise HTTPException(400, "Only dispatched trips can be completed")
    await db.trips.update_one({"id": tid}, {"$set": {"status": "completed", "completed_at": now_iso()}})
    await db.vehicles.update_one({"id": t["vehicle_id"]}, {"$set": {"status": "available"}})
    await db.drivers.update_one({"id": t["driver_id"]}, {"$set": {"status": "available"}})
    await notify("trip_completed", "Trip Completed", f"Trip {t['trip_code']} completed.", roles=["dispatcher", "fleet_manager", "financial_analyst"], meta={"trip_id": tid})
    return {"ok": True}

@api_router.post("/trips/{tid}/cancel")
async def cancel_trip(tid: str, user=Depends(require_roles("dispatcher"))):
    t = await db.trips.find_one({"id": tid})
    if not t: raise HTTPException(404, "Not found")
    if t["status"] in ["completed", "cancelled"]:
        raise HTTPException(400, "Cannot cancel completed/cancelled trip")
    await db.trips.update_one({"id": tid}, {"$set": {"status": "cancelled", "cancelled_at": now_iso()}})
    if t["status"] == "dispatched":
        await db.vehicles.update_one({"id": t["vehicle_id"]}, {"$set": {"status": "available"}})
        await db.drivers.update_one({"id": t["driver_id"]}, {"$set": {"status": "available"}})
    return {"ok": True}

@api_router.delete("/trips/{tid}")
async def delete_trip(tid: str, user=Depends(require_roles("dispatcher"))):
    t = await db.trips.find_one({"id": tid})
    if t and t["status"] == "dispatched":
        raise HTTPException(400, "Cannot delete dispatched trip; cancel it first")
    await db.trips.delete_one({"id": tid})
    return {"ok": True}

# ---------------- Maintenance ----------------
@api_router.get("/maintenance")
async def list_maintenance(status: Optional[str] = None, user=Depends(get_current_user)):
    query = {}
    if status: query["status"] = status
    items = await db.maintenance.find(query).sort("created_at", -1).to_list(1000)
    return [clean(i) for i in items]

@api_router.post("/maintenance")
async def create_maintenance(body: MaintenanceIn, user=Depends(require_roles("fleet_manager"))):
    v = await db.vehicles.find_one({"id": body.vehicle_id})
    if not v: raise HTTPException(400, "Vehicle not found")
    if v["status"] == "on_trip":
        raise HTTPException(400, "Cannot start maintenance while vehicle is On Trip")
    if v["status"] == "retired":
        raise HTTPException(400, "Retired vehicle cannot be maintained")
    doc = body.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["maintenance_code"] = f"MNT-{doc['id'][:8].upper()}"
    doc["status"] = "open"
    doc["created_at"] = now_iso()
    await db.maintenance.insert_one(doc)
    await db.vehicles.update_one({"id": v["id"]}, {"$set": {"status": "in_shop"}})
    await notify("vehicle_in_shop", "Vehicle in Shop", f"{v['registration_number']} moved to In Shop", roles=["fleet_manager"], meta={"vehicle_id": v["id"]})
    if body.cost > 10000:
        await notify("high_maintenance_cost", "High Maintenance Cost", f"Maintenance cost {body.cost} exceeds threshold", roles=["fleet_manager", "financial_analyst"])
    return clean(doc)

@api_router.post("/maintenance/{mid}/close")
async def close_maintenance(mid: str, user=Depends(require_roles("fleet_manager"))):
    m = await db.maintenance.find_one({"id": mid})
    if not m: raise HTTPException(404, "Not found")
    if m["status"] == "closed":
        raise HTTPException(400, "Already closed")
    await db.maintenance.update_one({"id": mid}, {"$set": {"status": "closed", "closed_at": now_iso()}})
    v = await db.vehicles.find_one({"id": m["vehicle_id"]})
    if v and v["status"] != "retired":
        await db.vehicles.update_one({"id": v["id"]}, {"$set": {"status": "available"}})
    return {"ok": True}

@api_router.delete("/maintenance/{mid}")
async def delete_maintenance(mid: str, user=Depends(require_roles("fleet_manager"))):
    await db.maintenance.delete_one({"id": mid})
    return {"ok": True}

# ---------------- Fuel ----------------
@api_router.get("/fuel")
async def list_fuel(vehicle_id: Optional[str] = None, user=Depends(get_current_user)):
    query = {}
    if vehicle_id: query["vehicle_id"] = vehicle_id
    items = await db.fuel_logs.find(query).sort("date", -1).to_list(1000)
    return [clean(i) for i in items]

@api_router.post("/fuel")
async def create_fuel(body: FuelIn, user=Depends(require_roles("fleet_manager", "dispatcher"))):
    doc = body.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["created_at"] = now_iso()
    await db.fuel_logs.insert_one(doc)
    # Also add expense record
    await db.expenses.insert_one({
        "id": str(uuid.uuid4()),
        "vehicle_id": body.vehicle_id,
        "expense_type": "fuel",
        "amount": body.cost,
        "date": body.date,
        "description": f"Fuel: {body.fuel_quantity}L",
        "created_at": now_iso(),
    })
    return clean(doc)

@api_router.delete("/fuel/{fid}")
async def delete_fuel(fid: str, user=Depends(require_roles("fleet_manager"))):
    await db.fuel_logs.delete_one({"id": fid})
    return {"ok": True}

# ---------------- Expenses ----------------
@api_router.get("/expenses")
async def list_expenses(expense_type: Optional[str] = None, user=Depends(get_current_user)):
    query = {}
    if expense_type: query["expense_type"] = expense_type
    items = await db.expenses.find(query).sort("date", -1).to_list(2000)
    return [clean(i) for i in items]

@api_router.post("/expenses")
async def create_expense(body: ExpenseIn, user=Depends(require_roles("financial_analyst", "fleet_manager"))):
    doc = body.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["created_at"] = now_iso()
    await db.expenses.insert_one(doc)
    return clean(doc)

@api_router.delete("/expenses/{eid}")
async def delete_expense(eid: str, user=Depends(require_roles("financial_analyst", "fleet_manager"))):
    await db.expenses.delete_one({"id": eid})
    return {"ok": True}

# ---------------- Notifications ----------------
@api_router.get("/notifications")
async def list_notifications(user=Depends(get_current_user)):
    items = await db.notifications.find().sort("created_at", -1).limit(50).to_list(50)
    role = user["role"]
    filtered = [clean(n) for n in items if not n.get("roles") or role in n["roles"]]
    return filtered

@api_router.post("/notifications/{nid}/read")
async def read_notification(nid: str, user=Depends(get_current_user)):
    await db.notifications.update_one({"id": nid}, {"$set": {"read": True}})
    return {"ok": True}

@api_router.post("/notifications/check-alerts")
async def check_alerts(user=Depends(get_current_user)):
    """Scan for license expiry & pending alerts."""
    today = datetime.now(timezone.utc).date()
    drivers = await db.drivers.find().to_list(1000)
    created = 0
    for d in drivers:
        try:
            exp = datetime.fromisoformat(d["license_expiry"]).date()
            days = (exp - today).days
            if 0 <= days <= 30:
                key = f"license_{d['id']}_{exp.isoformat()}"
                existing = await db.notifications.find_one({"meta.key": key})
                if not existing:
                    await notify("license_expiring", "License Expiring Soon",
                                 f"Driver {d['full_name']} license expires in {days} days",
                                 roles=["safety_officer", "fleet_manager"],
                                 meta={"key": key, "driver_id": d["id"]})
                    created += 1
        except Exception:
            pass
    return {"ok": True, "created": created}

# ---------------- Dashboard ----------------
@api_router.get("/dashboard/summary")
async def dashboard_summary(user=Depends(get_current_user)):
    vehicles = await db.vehicles.find().to_list(2000)
    drivers = await db.drivers.find().to_list(2000)
    trips = await db.trips.find().to_list(2000)
    def count(items, key, val):
        return sum(1 for i in items if i.get(key) == val)
    total_v = len(vehicles)
    on_trip_v = count(vehicles, "status", "on_trip")
    fleet_util = round((on_trip_v / total_v * 100), 1) if total_v else 0
    return {
        "vehicles": {
            "total": total_v,
            "available": count(vehicles, "status", "available"),
            "on_trip": on_trip_v,
            "in_shop": count(vehicles, "status", "in_shop"),
            "retired": count(vehicles, "status", "retired"),
        },
        "drivers": {
            "total": len(drivers),
            "on_duty": count(drivers, "status", "on_trip") + count(drivers, "status", "available"),
            "on_trip": count(drivers, "status", "on_trip"),
            "available": count(drivers, "status", "available"),
            "off_duty": count(drivers, "status", "off_duty"),
            "suspended": count(drivers, "status", "suspended"),
        },
        "trips": {
            "active": count(trips, "status", "dispatched"),
            "draft": count(trips, "status", "draft"),
            "completed": count(trips, "status", "completed"),
            "cancelled": count(trips, "status", "cancelled"),
        },
        "fleet_utilization": fleet_util,
    }

@api_router.get("/dashboard/recent-trips")
async def recent_trips(user=Depends(get_current_user)):
    trips = await db.trips.find().sort("created_at", -1).limit(8).to_list(8)
    out = []
    for t in trips:
        v = await db.vehicles.find_one({"id": t["vehicle_id"]})
        d = await db.drivers.find_one({"id": t["driver_id"]})
        c = clean(t)
        c["vehicle_reg"] = v["registration_number"] if v else "-"
        c["driver_name"] = d["full_name"] if d else "-"
        out.append(c)
    return out

# ---------------- Reports ----------------
@api_router.get("/reports/summary")
async def reports_summary(user=Depends(get_current_user)):
    vehicles = await db.vehicles.find().to_list(2000)
    trips = await db.trips.find().to_list(2000)
    fuel_logs = await db.fuel_logs.find().to_list(2000)
    maintenance = await db.maintenance.find().to_list(2000)
    expenses = await db.expenses.find().to_list(2000)

    total_fuel_cost = sum(f.get("cost", 0) for f in fuel_logs)
    total_fuel_qty = sum(f.get("fuel_quantity", 0) for f in fuel_logs)
    total_maint_cost = sum(m.get("cost", 0) for m in maintenance)
    total_revenue = sum(t.get("revenue", 0) for t in trips if t.get("status") == "completed")
    total_distance = sum(t.get("planned_distance", 0) for t in trips if t.get("status") == "completed")
    fuel_efficiency = round((total_distance / total_fuel_qty), 2) if total_fuel_qty else 0
    operational_cost = total_fuel_cost + total_maint_cost

    # Per-vehicle
    per_vehicle = []
    for v in vehicles:
        vfuel = sum(f.get("cost", 0) for f in fuel_logs if f.get("vehicle_id") == v["id"])
        vfuel_q = sum(f.get("fuel_quantity", 0) for f in fuel_logs if f.get("vehicle_id") == v["id"])
        vmaint = sum(m.get("cost", 0) for m in maintenance if m.get("vehicle_id") == v["id"])
        vrev = sum(t.get("revenue", 0) for t in trips if t.get("vehicle_id") == v["id"] and t.get("status") == "completed")
        vdist = sum(t.get("planned_distance", 0) for t in trips if t.get("vehicle_id") == v["id"] and t.get("status") == "completed")
        acq = v.get("acquisition_cost", 1) or 1
        roi = round(((vrev - (vfuel + vmaint)) / acq) * 100, 2)
        per_vehicle.append({
            "vehicle_id": v["id"],
            "registration_number": v["registration_number"],
            "fuel_cost": vfuel,
            "maintenance_cost": vmaint,
            "revenue": vrev,
            "distance": vdist,
            "fuel_efficiency": round((vdist / vfuel_q), 2) if vfuel_q else 0,
            "roi_percent": roi,
        })

    # Expense breakdown
    by_type = {}
    for e in expenses:
        by_type[e["expense_type"]] = by_type.get(e["expense_type"], 0) + e.get("amount", 0)

    # Monthly trend last 6 months
    from collections import defaultdict
    monthly = defaultdict(lambda: {"fuel": 0, "maintenance": 0, "revenue": 0})
    for f in fuel_logs:
        month = f["date"][:7]
        monthly[month]["fuel"] += f.get("cost", 0)
    for m in maintenance:
        month = m["date"][:7]
        monthly[month]["maintenance"] += m.get("cost", 0)
    for t in trips:
        if t.get("status") == "completed" and t.get("end_date"):
            month = t["end_date"][:7]
            monthly[month]["revenue"] += t.get("revenue", 0)
    trend = [{"month": k, **v} for k, v in sorted(monthly.items())]

    return {
        "totals": {
            "fuel_cost": total_fuel_cost,
            "maintenance_cost": total_maint_cost,
            "operational_cost": operational_cost,
            "revenue": total_revenue,
            "distance": total_distance,
            "fuel_efficiency": fuel_efficiency,
        },
        "per_vehicle": per_vehicle,
        "expense_by_type": [{"name": k, "value": v} for k, v in by_type.items()],
        "monthly_trend": trend,
    }

# ---------------- Export ----------------
import io, csv
from fastapi.responses import Response as FResp

@api_router.get("/export/{entity}.csv")
async def export_csv(entity: str, user=Depends(get_current_user)):
    coll_map = {
        "vehicles": db.vehicles,
        "drivers": db.drivers,
        "trips": db.trips,
        "maintenance": db.maintenance,
        "fuel": db.fuel_logs,
        "expenses": db.expenses,
    }
    if entity not in coll_map:
        raise HTTPException(404, "Unknown entity")
    items = await coll_map[entity].find().to_list(5000)
    items = [clean(i) for i in items]
    if not items:
        return FResp(content="", media_type="text/csv")
    keys = list(items[0].keys())
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=keys, extrasaction="ignore")
    w.writeheader()
    for it in items:
        w.writerow({k: it.get(k, "") for k in keys})
    return FResp(content=buf.getvalue(), media_type="text/csv",
                 headers={"Content-Disposition": f'attachment; filename="{entity}.csv"'})

# ---------------- Seed ----------------
async def seed():
    await db.users.create_index("email", unique=True)
    await db.vehicles.create_index("registration_number", unique=True)

    users_seed = [
        ("admin@transitops.com", "admin123", "Admin User", "fleet_manager"),
        ("manager@transitops.com", "manager123", "Riya Fleet", "fleet_manager"),
        ("dispatcher@transitops.com", "dispatch123", "Marco Dispatch", "dispatcher"),
        ("safety@transitops.com", "safety123", "Ava Safety", "safety_officer"),
        ("finance@transitops.com", "finance123", "Leo Finance", "financial_analyst"),
    ]
    for email, pw, name, role in users_seed:
        existing = await db.users.find_one({"email": email})
        if not existing:
            await db.users.insert_one({
                "id": str(uuid.uuid4()),
                "email": email,
                "password_hash": hash_password(pw),
                "name": name,
                "role": role,
                "created_at": now_iso(),
            })

    if await db.vehicles.count_documents({}) == 0:
        vehicles = [
            ("MH12AB1234", "Titan-01", "Volvo FH16", "truck", 25000, 82000, 3500000, "available", "West"),
            ("KA05CD5678", "Falcon-02", "Tata Prima", "truck", 18000, 45000, 2100000, "available", "South"),
            ("DL01EF9012", "Comet-03", "Ashok Leyland 4225", "trailer", 40000, 120000, 4200000, "in_shop", "North"),
            ("MH14GH3456", "Nova-04", "BharatBenz 2823R", "truck", 22000, 55000, 3100000, "available", "West"),
            ("KA02IJ7890", "Orion-05", "Volvo VNL", "trailer", 35000, 91000, 3800000, "retired", "South"),
            ("HR26KL2345", "Vega-06", "Eicher Pro 8035", "container", 20000, 12000, 2500000, "available", "North"),
            ("GJ01MN6789", "Sirius-07", "Tata Ultra", "van", 3500, 34000, 950000, "available", "West"),
            ("TN22OP1122", "Draco-08", "Mahindra Blazo", "truck", 28000, 76000, 3300000, "available", "South"),
        ]
        for reg, name, model, vtype, cap, odo, cost, status, region in vehicles:
            await db.vehicles.insert_one({
                "id": str(uuid.uuid4()),
                "registration_number": reg,
                "vehicle_name": name,
                "vehicle_model": model,
                "vehicle_type": vtype,
                "max_load_capacity": cap,
                "odometer_reading": odo,
                "acquisition_cost": cost,
                "status": status,
                "region": region,
                "created_at": now_iso(),
            })

    if await db.drivers.count_documents({}) == 0:
        today = datetime.now(timezone.utc).date()
        drivers = [
            ("Rajesh Kumar", "DL-1420110012345", "HMV", (today + timedelta(days=400)).isoformat(), "+91-9876543210", 92, "available"),
            ("Sarah Johnson", "MH-1420110098765", "HMV", (today + timedelta(days=20)).isoformat(), "+91-9812345678", 88, "available"),
            ("Amit Sharma", "KA-1420110023456", "LMV", (today + timedelta(days=180)).isoformat(), "+91-9988776655", 76, "available"),
            ("Priya Nair", "TN-1420110034567", "HMV", (today + timedelta(days=610)).isoformat(), "+91-9871122334", 95, "available"),
            ("David Chen", "GJ-1420110045678", "HMV", (today + timedelta(days=-10)).isoformat(), "+91-9765432109", 65, "suspended"),
            ("Fatima Ali", "DL-1420110056789", "LMV", (today + timedelta(days=90)).isoformat(), "+91-9654321098", 84, "off_duty"),
        ]
        for name, lic, cat, exp, phone, score, status in drivers:
            await db.drivers.insert_one({
                "id": str(uuid.uuid4()),
                "full_name": name,
                "license_number": lic,
                "license_category": cat,
                "license_expiry": exp,
                "contact_number": phone,
                "safety_score": score,
                "status": status,
                "created_at": now_iso(),
            })

    if await db.trips.count_documents({}) == 0:
        vs = await db.vehicles.find({"status": "available"}).to_list(10)
        ds = await db.drivers.find({"status": "available"}).to_list(10)
        if len(vs) >= 3 and len(ds) >= 3:
            # Dispatch first
            t1 = {
                "id": str(uuid.uuid4()),
                "trip_code": "TRP-DEMO001",
                "source": "Mumbai",
                "destination": "Pune",
                "vehicle_id": vs[0]["id"],
                "driver_id": ds[0]["id"],
                "cargo_weight": 12000,
                "planned_distance": 150,
                "start_date": now_iso(),
                "end_date": None,
                "revenue": 45000,
                "status": "dispatched",
                "created_at": now_iso(),
                "dispatched_at": now_iso(),
            }
            await db.trips.insert_one(t1)
            await db.vehicles.update_one({"id": vs[0]["id"]}, {"$set": {"status": "on_trip"}})
            await db.drivers.update_one({"id": ds[0]["id"]}, {"$set": {"status": "on_trip"}})

            # Completed trips
            for i in range(6):
                end = (datetime.now(timezone.utc) - timedelta(days=i*10)).isoformat()
                await db.trips.insert_one({
                    "id": str(uuid.uuid4()),
                    "trip_code": f"TRP-DEMO{100+i:03d}",
                    "source": ["Bangalore", "Delhi", "Chennai", "Ahmedabad"][i % 4],
                    "destination": ["Hyderabad", "Jaipur", "Coimbatore", "Surat"][i % 4],
                    "vehicle_id": vs[(i % (len(vs)-1)) + 1]["id"],
                    "driver_id": ds[(i % (len(ds)-1)) + 1]["id"],
                    "cargo_weight": 8000 + i * 1000,
                    "planned_distance": 300 + i * 50,
                    "start_date": (datetime.now(timezone.utc) - timedelta(days=i*10+2)).isoformat(),
                    "end_date": end,
                    "revenue": 55000 + i * 8000,
                    "status": "completed",
                    "created_at": end,
                })
            # Draft
            await db.trips.insert_one({
                "id": str(uuid.uuid4()),
                "trip_code": "TRP-DEMO999",
                "source": "Kolkata",
                "destination": "Bhubaneswar",
                "vehicle_id": vs[1]["id"],
                "driver_id": ds[1]["id"],
                "cargo_weight": 9500,
                "planned_distance": 440,
                "start_date": now_iso(),
                "revenue": 62000,
                "status": "draft",
                "created_at": now_iso(),
            })

    if await db.maintenance.count_documents({}) == 0:
        vshop = await db.vehicles.find_one({"status": "in_shop"})
        if vshop:
            await db.maintenance.insert_one({
                "id": str(uuid.uuid4()),
                "maintenance_code": "MNT-DEMO001",
                "vehicle_id": vshop["id"],
                "service_type": "Engine Overhaul",
                "description": "Full engine service + brake pad replacement",
                "date": now_iso(),
                "cost": 45000,
                "status": "open",
                "created_at": now_iso(),
            })
        # Historic closed maintenance
        vany = await db.vehicles.find({"status": "available"}).limit(3).to_list(3)
        for i, v in enumerate(vany):
            await db.maintenance.insert_one({
                "id": str(uuid.uuid4()),
                "maintenance_code": f"MNT-HIST{i:03d}",
                "vehicle_id": v["id"],
                "service_type": ["Oil Change", "Tire Replacement", "AC Service"][i],
                "description": "Routine service",
                "date": (datetime.now(timezone.utc) - timedelta(days=30 * (i+1))).isoformat(),
                "cost": 8000 + i * 2000,
                "status": "closed",
                "closed_at": (datetime.now(timezone.utc) - timedelta(days=25 * (i+1))).isoformat(),
                "created_at": (datetime.now(timezone.utc) - timedelta(days=30 * (i+1))).isoformat(),
            })

    if await db.fuel_logs.count_documents({}) == 0:
        vany = await db.vehicles.find().limit(4).to_list(4)
        for i in range(20):
            v = vany[i % len(vany)]
            date = (datetime.now(timezone.utc) - timedelta(days=i*4)).isoformat()
            qty = 120 + (i % 5) * 10
            cost = qty * 92
            await db.fuel_logs.insert_one({
                "id": str(uuid.uuid4()),
                "vehicle_id": v["id"],
                "date": date,
                "fuel_quantity": qty,
                "cost": cost,
                "odometer_reading": v.get("odometer_reading", 0) + i * 250,
                "created_at": date,
            })
            await db.expenses.insert_one({
                "id": str(uuid.uuid4()),
                "vehicle_id": v["id"],
                "expense_type": "fuel",
                "amount": cost,
                "date": date,
                "description": f"Fuel: {qty}L",
                "created_at": date,
            })

    if await db.expenses.count_documents({"expense_type": {"$ne": "fuel"}}) == 0:
        vany = await db.vehicles.find().limit(3).to_list(3)
        types = ["toll", "repair", "misc"]
        for i in range(9):
            v = vany[i % len(vany)]
            date = (datetime.now(timezone.utc) - timedelta(days=i*7)).isoformat()
            await db.expenses.insert_one({
                "id": str(uuid.uuid4()),
                "vehicle_id": v["id"],
                "expense_type": types[i % 3],
                "amount": 1500 + i * 300,
                "date": date,
                "description": f"{types[i%3].capitalize()} charge",
                "created_at": date,
            })

# ---------------- Bootstrap ----------------
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def _startup():
    await seed()
    logger.info("TransitOps seed complete")

@app.on_event("shutdown")
async def _shutdown():
    client.close()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "server:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )