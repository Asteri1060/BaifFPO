# CLAUDE.md
This file provides guidance when working with code in this repository.

## Project Overview
FPO Management Platform v2.0 — Production-grade Agri Supply Chain & ERP Backend for Farmer Producer Organizations. Supports farmers, suppliers, buyers, procurement, sales, inventory, finance, and real-time dashboards. No SHG logic — pure FPO domain model.

## Development Commands

### Backend (Node.js/TypeScript)
```bash
cd backend

# Development server with hot reload
npm run dev

# Build TypeScript
npm run build

# Run compiled server
npm run start

# Database
npm run generate         # Generate Prisma client
npm run migrate:dev      # Run migrations in dev mode
npm run migrate:deploy   # Deploy migrations to production
npm run seed             # Seed database with roles, FPO, crops, admin users

# Testing
npm run test             # Run all tests
npm run test:watch       # Watch mode
npm run test:coverage    # Coverage report

# Linting
npm run lint             # ESLint on src/**/*.{js,ts}
```

## Architecture (MVC Pattern)

### Module Structure (`backend/src/modules/`)
```
auth/           # JWT + OTP authentication, refresh token rotation
users/          # User management
fpo/            # FPO organization management
farmers/        # Farmer registration, profiles, membership IDs
demands/        # Demand aggregation, village-wise summaries
suppliers/      # Supplier registration, product catalog, quotations
buyers/         # Buyer registration, orders, payments
inventory/      # Stock management, batch tracking, reorder alerts
produce/        # Farmer produce listings (forward linkage marketplace)
sales/          # Sales orders, dispatch, delivery workflows
procurement/    # Purchase orders, GRN (goods receipt notes)
finance/        # Invoices, payments, ledger, financial summaries
dashboard/      # CEO dashboard, operations dashboard, analytics
notifications/  # Push notifications
reports/        # Report generation (CSV/PDF)
audit/          # Audit trail
health/         # Health checks
```

### Pattern: Routes → Controller → Service → Repository
Each module follows MVC:
- **Routes** (`*.routes.ts`): Define endpoints, apply RBAC middleware
- **Controller** (`*.controller.ts`): Handle HTTP, validate input, call service
- **Service** (`*.service.ts`): Business logic, orchestrate repositories
- **Repository** (`*.repository.ts`): Database access via Prisma (where needed)

### User Roles (RoleType enum)
- `SUPER_ADMIN` — Full system access
- `FPO_ADMIN` — FPO operations management
- `CEO` — Dashboard, reports, approvals
- `FARMER` — Profile, demands, produce listings
- `SUPPLIER` — Catalog, quotations, PO management
- `BUYER` — Browse produce, place orders
- `PROJECT_TEAM` — Read-only analytics
- `STOCK_HANDLER` — Inventory and GRN

### Key Architectural Patterns

**1. Multi-Tenancy**
- Every request carries `tenantId` from `tenantMiddleware`
- All database queries filter by `tenantId`

**2. Soft Deletes**
- Prisma extension auto-filters `deletedAt: null`
- `delete()` converts to `update({ deletedAt: new Date() })`

**3. Request Context**
- AsyncLocalStorage for `userId`, `tenantId`, `roles`

**4. Audit Logging**
- Prisma extension auto-creates AuditLog on all writes
- Manual `logAudit()` for business-critical operations

**5. WebSocket**
- Real-time dashboard feeds via `/ws`
- JWT-authenticated connections
- Tenant-scoped broadcasting

**6. Rate Limiting**
- Express rate limiter on all `/api/` routes
- Configurable via env vars

### Database (PostgreSQL + Prisma)

**Core Models:** User, Role, Farmer, FPO, Village, Crop, Supplier, Buyer
**Supply Chain:** Demand, DemandItem, SupplierProduct, Quotation, PurchaseOrder, GoodsReceipt
**Marketplace:** ProduceListing, SalesOrder, SalesItem
**Finance:** Invoice, Payment, Ledger
**System:** Notification, AuditLog, Document, QueueJob, SyncLog

### Background Processing
- **BullMQ** queues for notifications, reports
- **Workers** in `workers/` directory

### Environment Variables
```bash
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://...
JWT_SECRET=min-32-chars
JWT_REFRESH_SECRET=min-32-chars
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
UPLOAD_DIR=./uploads
CORS_ORIGIN=*
```

## API Documentation
Swagger UI available at: `http://localhost:5000/api/docs`

## Important Conventions

**Imports:** Use path alias `@/*` maps to `src/*`
**Immutability:** Ledger rows are immutable — never update
**Soft Delete:** Use `deletedAt` field
**Idempotency:** Financial operations use `idempotencyKey`
**Bilingual:** `name` (English) + `hindiName` fields
**TypeScript:** Strict mode. Avoid `any`, use `unknown` for untrusted input.

## CRITICAL RULE
This is FPO ERP / Supply Chain Backend — NOT SHG software.
No SHG modules, no SHG roles, no federation logic, no group savings.
