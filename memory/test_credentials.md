# TransitOps Test Credentials

All users share the same login endpoint: `POST /api/auth/login`
Login page: `/login`

| Email | Password | Role | Notes |
|---|---|---|---|
| admin@transitops.com | admin123 | fleet_manager | Primary admin |
| manager@transitops.com | manager123 | fleet_manager | Manages vehicles & maintenance |
| dispatcher@transitops.com | dispatch123 | dispatcher | Creates & dispatches trips |
| safety@transitops.com | safety123 | safety_officer | Manages drivers |
| finance@transitops.com | finance123 | financial_analyst | Views financial reports |

## Endpoints
- POST /api/auth/login
- POST /api/auth/logout
- GET  /api/auth/me
- POST /api/auth/forgot-password  (returns reset_token in response for demo)
- POST /api/auth/reset-password