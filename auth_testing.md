# TransitOps Auth Testing

## Users
- admin@transitops.com / admin123 (fleet_manager)
- manager@transitops.com / manager123 (fleet_manager)
- dispatcher@transitops.com / dispatch123 (dispatcher)
- safety@transitops.com / safety123 (safety_officer)
- finance@transitops.com / finance123 (financial_analyst)

## API tests

curl -c /tmp/cookies.txt -X POST http://localhost:8001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@transitops.com","password":"admin123"}'

curl -b /tmp/cookies.txt http://localhost:8001/api/auth/me