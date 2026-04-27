# CLAUDE.md
This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview
BaifApp is a multi-tenant API for managing Self-Help Groups (SHGs) and Farmer Producer Organizations (FPOs) in rural India. Supports offline-first operations with sync capabilities, bilingual content (English/Hindi), and role-based access control.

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

# Testing
npm run test             # Run all tests
npm run test:watch       # Watch mode
npm run test:coverage    # Coverage report
npm run test -- --testNamePattern="pattern"  # Run single test

# Linting
npm run lint             # ESLint on src/**/*.{js,ts}
```

## Architecture

### Layered Structure (`backend/src/`)
```
config/          # Database, Redis, queues, env, logger
modules/
  auth/          # Authentication service
  users/         # User management
  shg/           # SHG management
  fpo/           # FPO management
  products/      # Inventory & products
  transactions/  # Purchase/sale/distribution
  savings/       # Savings ledger
  loans/         # Loan management
  requests/      # Workflow requests (loan/input/training)
  notifications/ # Notification system
  reports/       # Report generation
  sync/          # Offline sync & conflict resolution
  audit/         # Audit logging
shared/
  middleware/    # Auth, RBAC, cache, rate-limit
  utils/         # Errors, asyncHandler, context
types/           # TypeScript definitions
workers/         # Background job workers
queues/          # BullMQ queue definitions
jobs/            # Scheduled jobs
```

### Pattern: Controller → Service → Repository
Each module follows this flow:
- **Routes** (`*.routes.ts`): Define endpoints, apply middleware
- **Controller** (`*.controller.ts`): Handle HTTP, validate input, call service
- **Service** (`*.service.ts`): Business logic, orchestrate repositories
- **Repository** (`*.repository.ts`): Database access via Prisma

### Key Architectural Patterns

**1. Multi-Tenancy**
- Every request carries `tenantId` from `tenantMiddleware`
- All database queries filter by `tenantId`
- Prisma extension auto-logs per-tenant operations

**2. Soft Deletes**
- Prisma extension auto-filters `deletedAt: null` on findMany/findFirst/count
- `delete()` operations convert to `update({ deletedAt: new Date() })`

**3. Request Context**
- `shared/utils/context.ts` provides AsyncLocalStorage for request-scoped data
- `userId`, `tenantId`, `roles` available throughout request lifecycle
- Used for audit logging and tenant isolation

**4. Audit & Sync Logging**
- Prisma extension auto-creates AuditLog entries on all write operations
- SyncLog entries created for offline support (PENDING → SYNCED)
- Skipped for infrastructure models (AuditLog, SyncLog, RefreshToken, etc.)

**5. Error Handling**
- Custom error classes in `shared/utils/errors.ts`: AppError, ValidationError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError
- `error.middleware.ts` handles Zod validation errors and formats responses
- All async routes wrapped with `asyncHandler`

**6. Validation**
- Zod schemas in `*.validation.ts` files
- `validate.middleware.ts` for request validation
- Environment validation in `config/env.ts`

### Database (PostgreSQL + Prisma)

**Key Models:**
- `Tenant` - Top-level isolation
- `User` - Members with roles via `UserRole`
- `SHG` / `FPO` - Organizations with memberships
- `SHG_FPO_Connection` - Consent-based SHG-FPO linking
- `SavingLedger` - Immutable financial entries
- `Transaction` / `TransactionItem` - Purchases, sales, distributions
- `Product` / `ProductStock` - Inventory with stock ledger
- `Request` / `RequestApproval` - Multi-step approval workflows
- `StockLedger` - Immutable inventory movements
- `SyncLog` - Offline change tracking

**Enums:**
- `RoleType`: ADMIN, SHG_LEADER, SUB_LEADER, TREASURER, SHG_MEMBER, FPO_ADMIN, FPO_STAFF, STOCK_HANDLER
- `RequestType`: LOAN, INPUT, TRAINING
- `RequestStatus`: PENDING, PENDING_ADMIN, REJECTED_BY_LEADER, REJECTED_BY_ADMIN, APPROVED, CANCELLED
- `TransactionType`: PURCHASE, SALE, DISTRIBUTION

### Background Processing
- **BullMQ** queues for notifications, reports, escalations
- **Workers** in `workers/` directory
- **Scheduled jobs** in `jobs/` (consistency checks, escalation)

### Environment Variables
```bash
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://...
JWT_SECRET=min-32-chars
JWT_REFRESH_SECRET=min-32-chars
JWT_EXPIRE=15m
JWT_REFRESH_EXPIRE=7d
LOG_LEVEL=info
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=
```

## Testing Structure

```
tests/
  unit/           # Unit tests (Jest)
  integration/    # API integration tests
  e2e/            # End-to-end tests
  fixtures/       # Test data factories
  helpers/        # Test utilities
  setup/          # Test configuration
```

## Important Conventions

**Imports:** Use path alias `@/*` maps to `src/*`

**Immutability:** Ledger rows (`SavingLedger`, `StockLedger`) are immutable - never update

**Soft Delete:** Use repository `delete()` method which sets `deletedAt` + `isActive: false`

**Idempotency:** Financial operations use `idempotencyKey` to prevent duplicates

**Bilingual Support:** `name` (English) + `hindiName` fields for user-facing content

**TypeScript:** Strict mode enabled. Avoid `any`, use `unknown` for untrusted input.
