# Product Requirements Document (PRD)
# SHG + FPO Management Platform API

**Version:** 1.0  
**Date:** 2026-04-21  
**Status:** Draft  
**Owner:** Innovative TechHub — BaifApp Team  

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Goals & Success Metrics](#2-goals--success-metrics)
3. [Target Users & Personas](#3-target-users--personas)
4. [Scope](#4-scope)
5. [Functional Requirements](#5-functional-requirements)
   - 5.1 Auth Module
   - 5.2 User & Role System
   - 5.3 SHG Module
   - 5.4 Savings Ledger
   - 5.5 Request System (Loan / Input / Training)
   - 5.6 FPO Module
   - 5.7 Product & Stock Module
   - 5.8 Transaction Module
   - 5.9 Beneficiary Tracking
   - 5.10 Reports
   - 5.11 Notifications
   - 5.12 Audit & Logging
6. [Non-Functional Requirements](#6-non-functional-requirements)
7. [Data Model](#7-data-model)
8. [API Surface](#8-api-surface)
9. [Workflows & State Machines](#9-workflows--state-machines)
10. [Error Handling & Idempotency](#10-error-handling--idempotency)
11. [Concurrency & Transaction Strategy](#11-concurrency--transaction-strategy)
12. [Offline Sync Protocol](#12-offline-sync-protocol)
13. [Testing Strategy](#13-testing-strategy)
14. [Negative Test Matrix](#14-negative-test-matrix)
15. [Security Controls Summary](#15-security-controls-summary)
16. [Audit & Compliance](#16-audit--compliance)
17. [Deployment & DevOps](#17-deployment--devops)
18. [Monitoring & Alerting](#18-monitoring--alerting)
19. [Migration & Backward Compatibility](#19-migration--backward-compatibility)
20. [Implementation Milestones](#20-implementation-milestones)

---

## 1. Executive Summary

This document defines the **Product Requirements** for a production-grade backend API supporting **Self Help Groups (SHGs)** and **Farmer Producer Organizations (FPOs)**.

The platform covers all core modules:

| Module | Description |
|---|---|
| Auth | JWT + OTP-based authentication with refresh-token rotation |
| Users / Roles | RBAC with multi-role assignment |
| SHG | Group creation, member management, role assignment |
| Savings | Immutable savings ledger with balance calculation |
| Requests | Loan / Input / Training request approval workflows |
| FPO | Organization onboarding, SHG consent linking |
| Products / Stock | Catalog management with immutable stock ledger |
| Transactions | Atomic purchase/sale flows with inventory check |
| Beneficiaries | Impact tracking per transaction |
| Reports | Filterable, exportable (CSV/PDF) reports via BullMQ |
| Notifications | Async email/SMS/push via BullMQ |
| Audit | Immutable audit trail for all sensitive actions |

**Design Pillars:** Hindi-first, offline-capable, multi-tenant, secure, scalable.

**Compliance:** OWASP Top-10 adherence, GDPR soft-delete & data retention policies, PostgreSQL + Redis + BullMQ + Prisma ORM.

---

## 2. Goals & Success Metrics

| Goal | Metric |
|---|---|
| **Data Integrity** | Zero lost/corrupted transactions; 100% auditable |
| **Performance** | API latency < 200 ms for common queries; 1,000 concurrent users |
| **Reliability** | 99.9% uptime; automatic DB/Redis failover |
| **Security** | No OWASP Top-10 vulnerabilities; 100% auth attempts logged |
| **Adoption** | ≥ 50 SHGs and 5 FPOs onboarded within 6 months of launch |
| **Compliance** | GDPR / SPOC-ready (data retention, soft deletes, consent records) |

**Key Tracked Metrics:** Error rates · Average response time · DB query performance · Audit log completeness.

---

## 3. Target Users & Personas

| Persona | Key Responsibilities |
|---|---|
| **Admin** | Central authority; manages SHGs/FPOs, approves requests |
| **SHG Leader / Treasurer** | Creates SHG, invites members, manages savings |
| **SHG Sub-Leader / Member** | Submits savings, loan/input/training requests |
| **FPO Admin / Staff** | Onboards FPO, connects SHGs, manages products & transactions |
| **Stock Handler** | Updates product inventory levels |

Each persona has role-based access. Only an SHG Leader can approve member requests; only a Stock Handler can adjust inventory.

---

## 4. Scope

### In-Scope
- Auth (JWT + Refresh tokens)
- User / Role Management
- SHG Management (create, add members, roles)
- Savings Ledger
- Request Workflows (Loan / Input / Training)
- FPO Management (onboarding, consent linking)
- Product Catalog & Stock
- Transactions (purchase / sale / payment tracking)
- Beneficiary Tracking
- Reports (exportable)
- Notifications (via BullMQ)
- Auditing

### Out-of-Scope
- UI / Frontend
- Blockchain features
- AI features
- External marketplace integration
- Payment gateway (manual payment tracking only)

---

## 5. Functional Requirements

### 5.1 Auth Module

| Requirement | Detail |
|---|---|
| **Login** | Supports OTP and/or password. Issues short-lived JWT access tokens (5–15 min) and long-lived refresh tokens. |
| **Token Rotation** | On refresh, revoke old token, issue new pair. Detect reused revoked tokens → revoke all sessions. |
| **RBAC** | Roles (ADMIN, SHG_LEADER, SHG_TREASURER, FPO_ADMIN, etc.) enforced in middleware and service layer. |
| **Multi-Device Sessions** | Track active tokens per user (device/IP); support "logout all". Detect unusual logins, require re-auth. |
| **Token Storage** | Access token in memory; refresh token as secure `httpOnly` cookie. CSRF protection applied. |

---

### 5.2 User & Role System

| Requirement | Detail |
|---|---|
| **User Management** | Full CRUD. Uniqueness enforced on email and phone. Email/phone verified at creation. |
| **Roles & Hierarchy** | Multiple roles per user via linking table. Roles: SHG_LEADER, SUB_LEADER, MEMBER, TREASURER, FPO_ADMIN, STOCK_HANDLER, etc. |
| **Permissions** | Resource-level. Only SHG_LEADER can add members; only FPO_ADMIN can add products. Checks in both middleware and service. |
| **Cross-Tenant Protection** | A user cannot access another SHG/FPO's data. All queries server-side filtered by tenant ID. |

---

### 5.3 SHG Module

| Requirement | Detail |
|---|---|
| **Create SHG** | Admins or SHG Leaders create an SHG record (name, location, purpose). |
| **Add Members** | Leader invites by phone/email. Invitation via OTP. Duplicate prevention: unique `(phone, shg_id)`. |
| **Assign Roles** | Leader assigns Sub-Leaders, Treasurer. One Leader per SHG; replacement workflow on leader exit. |
| **Membership Ledger** | Member record includes status (active/inactive) and audit fields. Soft-delete with `deleted_at`. |
| **Edge Cases** | Prevent same person added twice. Require new leader assignment before removing old leader. |

---

### 5.4 Savings Ledger

| Requirement | Detail |
|---|---|
| **Entries** | Treasurer logs CREDIT or DEBIT per member: `{member_id, amount, type, source, timestamp}`. |
| **Balance Calculation** | Member balance = Σ credits − Σ debits. SHG total = Σ member balances. Balances computed, never stored directly. |
| **Immutability** | Entries never modified/deleted. Reversals create new opposite-type entries. |
| **Concurrency Control** | DB transactions + `SELECT … FOR UPDATE` on member's balance row to prevent race conditions. |
| **Idempotency** | Clients send `Idempotency-Key` header. Duplicate key → return original result. |
| **Negative Tests** | Prevent balance < 0. Reject double submissions (same idempotency key or receipt). |

---

### 5.5 Request System (Loan / Input / Training)

| Requirement | Detail |
|---|---|
| **Submission** | SHG Member creates request: `{type, amount, description}`. Initial status: `PENDING_LEADER`. |
| **Approval Workflow** | Leader approves → `PENDING_ADMIN` or rejects → `REJECTED`. Admin final-approves → `APPROVED` or rejects → `REJECTED`. |
| **State Machine** | Valid transitions enforced. Admin cannot approve before Leader. |
| **Timeout / Escalation** | Auto-escalate if leader idle > 48 hours (recommended). |
| **Duplicate Prevention** | Unique constraint `(user_id, type, status=PENDING_*)`. Reject identical pending resubmission. |
| **Audit** | All state changes logged in `audit_logs`. Notifications queued on final approve/reject. |

---

### 5.6 FPO Module

| Requirement | Detail |
|---|---|
| **FPO Onboarding** | Admin/FPO_Admin creates FPO entity (name, location, products offered). |
| **Connect SHGs** | SHG Members send consent requests to link SHG with FPO. Stores `{timestamp, accepted}`. FPO/Admin approves. |
| **Data Sharing** | Post-consent: linked SHG member basic profile and aggregated savings visible to FPO Admin only. Members may revoke consent. |
| **Membership Visibility** | FPO queries connected SHGs/members. All queries filter by consent flag. Unauthorized FPO access blocked. |

---

### 5.7 Product & Stock Module

| Requirement | Detail |
|---|---|
| **Product Catalog** | SHG Leader creates SHG products; FPO Admin creates FPO products. Fields: `{name, category, unit_price}`. |
| **Stock Handling** | Immutable `product_stock` ledger: each change (qty+, qty−, reason) creates a record. Current stock is derived. |
| **Role Enforcement** | Only `STOCK_HANDLER` role (within FPO or SHG) can adjust stock or price. Service layer double-checks. |
| **Validation** | Reject negative stock updates. If update causes stock < 0 → return `400 Bad Request`. Index on `product_id`. |

---

### 5.8 Transaction Module

| Requirement | Detail |
|---|---|
| **Transactions** | Fields: `{id, shg_id, product_id, fpo_id, member_id, quantity, unit_price, total_price, status, created_at}`. |
| **Atomicity** | Single DB transaction: insert transaction + items + stock decrement + payment record → all in one `BEGIN/COMMIT`. |
| **Payment Status** | Enum: `{PENDING, PARTIAL, COMPLETED, FAILED, REFUNDED}`. Mark COMPLETED only when funds confirmed. |
| **Inventory Check** | Pre-commit: ensure stock >= quantity. If insufficient → rollback → `409 Conflict`. |
| **Concurrency** | `SELECT … FOR UPDATE` on stock row during transaction. |
| **Idempotency** | `Idempotency-Key` header required. Replay → return previous response. Different payload + same key → `409 Conflict`. |
| **Failure Handling** | Payment fails after stock deducted → rollback entire transaction. Compensating job/alert for partial failures. |

---

### 5.9 Beneficiary Tracking

| Requirement | Detail |
|---|---|
| **Records** | Post approved transaction: `{fpo_id, shg_id, member_id, transaction_id, benefit_type}`. |
| **Aggregation** | Daily/weekly summaries per SHG and FPO for reporting. Stored in denormalized tables or materialized views. |

---

### 5.10 Reports

| Requirement | Detail |
|---|---|
| **Types** | Savings · Transaction · Inventory · Beneficiary. Filterable by date range, SHG/FPO, members. |
| **Data Source** | Real-time from DB (with indexes). Heavy reports use Redis cache or pre-aggregated snapshots. |
| **Export** | CSV/PDF via BullMQ background job to avoid blocking API. |
| **Cache** | Frequent report requests cached in Redis; invalidated on data change. |

---

### 5.11 Notifications

| Requirement | Detail |
|---|---|
| **Channels** | Email / SMS / Push via external services. Queued via BullMQ. |
| **Triggers** | Request approved/rejected, transaction completed. |
| **Failure Retry** | Exponential backoff retries. Failures logged and alerted. |

---

### 5.12 Audit & Logging

| Requirement | Detail |
|---|---|
| **Audit Logs** | Every sensitive action writes to `audit_logs`: `{actor_id, action, entity, before, after, timestamp}`. Append-only / tamper-proof. |
| **Security Logging** | Log all auth events, invalid attempts, token refreshes, rate limit triggers. Structured JSON: who, what, when, where. |
| **Monitoring Alerts** | Excessive failed logins or repeated validation errors trigger alerts. |

---

## 6. Non-Functional Requirements

### 6.1 Security

| Control | Requirement |
|---|---|
| **Authentication** | Short-lived JWT (15 min) + rotating refresh tokens. JWT secrets in env vars, not in code. |
| **Authorization** | RBAC on every endpoint; middleware + service layer enforcement. |
| **Input Validation** | All inputs validated with Zod/Joi. Reject unexpected fields, enforce length/range. |
| **Injection Protection** | Parameterized queries via Prisma. Sanitize any dynamic SQL fragments. |
| **Rate Limiting** | Redis-backed sliding window (global + strict per auth/high-value endpoints). |
| **Helmet & CORS** | Helmet for safe HTTP headers. Strict CORS: exact origin whitelist. |
| **HTTPS** | TLS enforced for all traffic. Secure cookies for refresh token. HSTS header. |
| **CSRF** | CSRF tokens on state-changing operations if cookies are used. |
| **OWASP** | Follow OWASP REST Security Cheat Sheet throughout. |

---

### 6.2 Performance & Scalability

| Control | Requirement |
|---|---|
| **Horizontal Scaling** | Stateless Node.js app; multiple instances behind load balancer. Redis + BullMQ workers scalable independently. |
| **Caching** | Redis for session store, rate-limit counters, dashboard/report caching. |
| **Indexing** | Indexes on all FK columns (user_id, shg_id, fpo_id) and common filters (status, created_at). |
| **Pagination** | All list endpoints support pagination (limit/offset or cursor). |
| **CDN** | File uploads (product images) served via S3/MinIO + CDN. |

---

### 6.3 Availability & Reliability

| Control | Requirement |
|---|---|
| **Health Check** | `/health` endpoint reports API + DB + Redis status. Used by Kubernetes liveness/readiness probes. |
| **High Availability** | Managed Postgres with replicas + auto-failover. Redis cluster with replication. |
| **Backups** | Automated daily DB backups + WAL archiving for PITR. Redis snapshot or replication backups. |
| **Data Retention** | Soft deletes with `deleted_at`. Purge/anonymize per policy. Time-based log retention. |

---

### 6.4 Observability & Logging

| Control | Requirement |
|---|---|
| **Structured Logging** | Pino for JSON logs. Context: request ID, user ID, endpoint, timing. No PII in logs. |
| **Monitoring** | `/metrics` endpoint for Prometheus (request count, error count, latency, queue lengths). Grafana dashboards. |
| **Error Tracking** | Sentry (or equivalent) for uncaught exceptions. |
| **Alerts** | High error rate · high latency · DB replication lag > 5s · Redis memory · BullMQ stuck jobs. |

---

### 6.5 Backups & Data Retention

| Policy | Detail |
|---|---|
| **Backup Strategy** | Full daily + WAL archiving. Retain: 7 daily / 4 weekly / 12 monthly. Regular restore testing. |
| **Retention Policy** | Hot: 30 days. Archive: older data to cold storage (e.g. S3 Glacier). GDPR deletion/anonymization on request. |
| **Immutable Archives** | Write-once backup (S3 Object Lock) for audit logs and financial backups. |

---

### 6.6 Multi-Tenancy

| Approach | Detail |
|---|---|
| **Data Isolation** | Shared DB with tenant discriminator column (`shg_id` / `fpo_id`) on every table. |
| **Security** | All queries include `WHERE tenant_id = current_tenant`. No cross-tenant data leakage. |
| **Scaling** | Single schema with tenant key (simpler for hundreds of SHGs; schema-per-tenant available as future option). |

---

### 6.7 Offline Sync

| Requirement | Detail |
|---|---|
| **Client Sync** | Clients queue changes offline (e.g. local SQLite). On reconnect, send batched requests with `idempotency_key` + `timestamp`. |
| **Server Handling** | Idempotency keys prevent duplicates. Conflict resolution: last-write-wins for non-critical; server authority for financial data. |
| **Sync API** | Endpoints accept bulk arrays; process in transaction. Return detailed per-item errors on failure. |

---

## 7. Data Model

### Entity-Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ USER_ROLES : has
    ROLE ||--o{ USER_ROLES : assigned
    SHG ||--o{ SHG_MEMBERS : has
    USER ||--o{ SHG_MEMBERS : is_member
    SHG ||--o{ SAVINGS_LEDGER : records
    USER ||--o{ SAVINGS_LEDGER : entry_by
    REQUEST ||--o{ APPROVALS : has
    USER ||--o{ REQUESTS : creates
    SHG ||--o{ REQUESTS : owns
    FPO ||--o{ CONNECTIONS : includes
    SHG ||--o{ CONNECTIONS : links
    USER ||--o{ CONNECTIONS : grants_consent
    PRODUCT ||--o{ PRODUCT_STOCK : changes
    SHG ||--o{ PRODUCT : owns
    FPO ||--o{ PRODUCT : owns
    TRANSACTION ||--o{ TRANSACTION_ITEMS : details
    PRODUCT ||--o{ TRANSACTION_ITEMS : includes
    TRANSACTION ||--o{ BENEFICIARIES : affects
    USER ||--o{ BENEFICIARIES : who_benefited
```

### Table Specifications

| Table | Key Fields / FKs | Constraints / Indexes | Soft Delete / Audit |
|---|---|---|---|
| **users** | id, name, email, phone, password | UNIQUE(email), UNIQUE(phone), INDEX(role_id) | `deleted_at`; `created_at`, `updated_at`, `created_by` |
| **roles** | id, name | UNIQUE(name) | `deleted_at` |
| **user_roles** | user_id (FK), role_id (FK) | PK(user_id, role_id); INDEX(user_id), INDEX(role_id) | — |
| **shgs** | id, name, location, created_by | UNIQUE(name), INDEX(created_by) | `deleted_at`; audit columns |
| **shg_members** | id, shg_id (FK), user_id (FK) | UNIQUE(shg_id, user_id); INDEX(shg_id), INDEX(user_id) | `deleted_at`, `joined_at` |
| **savings_ledger** | id, shg_id (FK), member_id (FK), type (C/D), amount, entry_time | INDEX(shg_id), INDEX(member_id) | Immutable (no updates); soft-delete only |
| **requests** | id, shg_id (FK), user_id (FK), type, status, created_at | INDEX(shg_id), INDEX(status) | `deleted_at`; audit trail |
| **approvals** | id, request_id (FK), user_id (FK), role, action, timestamp | INDEX(request_id) | — |
| **fpos** | id, name, location, created_by | UNIQUE(name), INDEX(created_by) | `deleted_at` |
| **connections** | id, shg_id (FK), user_id (FK), fpo_id (FK), consent_given | UNIQUE(shg_id, fpo_id), INDEX(fpo_id) | `revoked_at` |
| **products** | id, owner_type (SHG/FPO), owner_id (FK), name, unit_price | INDEX(owner_id), INDEX(name) | `deleted_at` |
| **product_stock** | id, product_id (FK), change_qty, reason, timestamp | INDEX(product_id) | Immutable ledger |
| **transactions** | id, shg_id (FK), fpo_id (FK), member_id (FK), total_amount, status, created_at | INDEX(shg_id), INDEX(fpo_id), INDEX(status) | `deleted_at` |
| **transaction_items** | id, transaction_id (FK), product_id (FK), quantity, price | — | — |
| **beneficiaries** | id, transaction_id (FK), member_id (FK), fpo_id (FK), benefit_date | INDEX(fpo_id), INDEX(member_id) | — |
| **reports** | id, type, parameters (JSON), data (JSON), created_at | INDEX(type) | — |
| **notifications** | id, user_id (FK), type, payload (JSON), status, sent_at | INDEX(user_id), INDEX(status) | — |
| **audit_logs** | id, actor_id (FK), action, entity, entity_id, details (JSON), timestamp | INDEX(actor_id), INDEX(entity) | Immutable (append-only) |

> All FKs use `ON DELETE CASCADE` where appropriate. Most tables include `created_at`, `updated_at`, `created_by`. Soft deletes via `deleted_at TIMESTAMP NULL`; ORM always applies `WHERE deleted_at IS NULL`.

---

## 8. API Surface

| Method | Path | Auth | Input | Output |
|---|---|---|---|---|
| `POST` | `/auth/login` | Public | `{phone/email, password/otp}` | `{accessToken, refreshToken, user}` |
| `POST` | `/auth/refresh` | Bearer | `{refreshToken cookie}` | New token pair |
| `GET` | `/users/me` | Bearer | — | User profile |
| `POST` | `/users` | ADMIN | `{name, email, phone, …}` | Created user |
| `PATCH` | `/users/:id` | RBAC/Admin | Fields to update | Updated user |
| `POST` | `/shgs` | ADMIN/SHG_LEADER | `{name, …}` | Created SHG |
| `GET` | `/shgs/:id` | Auth+RBAC | — | SHG details + members |
| `POST` | `/shg/:id/members` | SHG_LEADER | `{userId}` | Added member |
| `PATCH` | `/shg/:id/members/:mid` | SHG_LEADER | `{role}` | Updated member role |
| `POST` | `/savings` | TREASURER | `{memberId, type, amount}` | Ledger entry created |
| `GET` | `/savings/ledger` | Auth | Date range, member filters | List of entries |
| `POST` | `/requests` | MEMBER | `{type, amount, reason}` | Request (PENDING_LEADER) |
| `PATCH` | `/requests/:id/approve` | SHG_LEADER | — | `{status: PENDING_ADMIN}` |
| `PATCH` | `/requests/:id/final-approve` | ADMIN | — | `{status: APPROVED}` |
| `PATCH` | `/requests/:id/reject` | LEADER/ADMIN | — | `{status: REJECTED}` |
| `POST` | `/fpos` | ADMIN/FPO_ADMIN | `{name, location, …}` | Created FPO |
| `POST` | `/fpos/:id/connect` | MEMBER/SHG_LEADER | `{shg_id}` | `{status: PENDING_CONSENT}` |
| `POST` | `/products` | SHG_LEADER/FPO_ADMIN | `{ownerId, name, price}` | New product |
| `PATCH` | `/products/:id/stock` | STOCK_HANDLER | `{change_qty, reason}` | `{new_stock_level}` |
| `POST` | `/transactions` | FPO_ADMIN/FPO_STAFF | `{shg_id, items, paymentInfo}` | `{transactionId, status}` |
| `GET` | `/transactions` | Auth+RBAC | Query filters | List of transactions |
| `GET` | `/reports/savings` | Auth+RBAC | `{shg_id, dateRange}` | Aggregated report |
| `GET` | `/reports/transactions` | Auth+RBAC | `{fpo_id, dateRange}` | Transaction report |
| `GET` | `/reports/beneficiaries` | Auth+RBAC | `{shg_id, dateRange}` | `{totalBeneficiaries}` |
| `GET` | `/health` | Public | — | `{status, db, redis}` |

> All protected endpoints use `Authorization: Bearer <accessToken>`. Returns `401` for missing auth, `403` for insufficient permission. All endpoints prefixed `/v1` for versioning.

---

## 9. Workflows & State Machines

### 9.1 Request Approval Flow

```mermaid
flowchart LR
  subgraph RequestFlow["Request Approval Flow"]
    M[Member submits request] -->|Pending| L[Leader approves/rejects]
    L -->|Reject| R1[Request Rejected]
    L -->|Approve| A[Admin approves/rejects]
    A -->|Reject| R1
    A -->|Approve| F[Request Approved]
    F -->|Notify Member via Queue| Q[Queue Notification]
  end
```

### 9.2 Transaction Flow

```mermaid
flowchart LR
  subgraph TransactionFlow["Transaction Purchase/Sale Flow"]
    U[FPO initiates purchase] --> S[Check Stock]
    S -->|Insufficient| F1[Fail Transaction]
    S -->|Available| C["Create Transaction (DB Tx)"]
    C --> D["Deduct Stock (FOR UPDATE)"]
    D --> P[Record Payment Info]
    P --> B[Update Beneficiaries]
    B --> Q2[Queue notifications/audit]
    Q2 --> E[Transaction Completed]
  end
```

### 9.3 Offline Sync Protocol

```mermaid
flowchart LR
  subgraph OfflineSync["Offline Sync Protocol"]
    C1[Client collects offline actions]
    C1 -->|"Attach Idempotency-Key & Timestamp"| S2[Sync Endpoint]
    S2 --> V[Validate payload, auth user]
    V --> DB1[Begin DB transaction]
    DB1 --> A1[Apply each action idempotently]
    A1 --> DB2[Commit]
    DB2 --> R2[Return results to client]
  end
```

---

## 10. Error Handling & Idempotency

| HTTP Code | Scenario | Behavior |
|---|---|---|
| `400` | Invalid input / business-rule violation | Return details. Log invalid input event. |
| `401` | Missing or expired JWT | Return generic unauthorized error. |
| `403` | Wrong role or cross-tenant access | Return forbidden. Do not reveal resource existence. |
| `404` | Resource not found | Return not found. Do not reveal if resource exists to unauthorized user. |
| `409` | Duplicate / idempotency key reused with different payload | Return conflict. |
| `429` | Rate limit exceeded | Return `Retry-After` header. |
| `500` | Unexpected server error | Generic error JSON per RFC 7807. Never leak stack traces. |

**Idempotency Rules:**
- All write endpoints (POST/PATCH) for financial or offline-sync actions require `Idempotency-Key` header.
- Server stores `(user_id, action_id) → result` map.
- On replay with same key + same payload → return cached response (`200`).
- On replay with same key + different payload → `409 Conflict`.

---

## 11. Concurrency & Transaction Strategy

| Strategy | Detail |
|---|---|
| **ACID Transactions** | Multi-step operations use PostgreSQL transactions (`BEGIN/COMMIT`). |
| **Row-Level Locks** | `SELECT … FOR UPDATE` on critical rows (balances, stock). Short-held to reduce contention. |
| **Isolation Level** | Default: Read Committed. Critical flows (transactions): consider `SERIALIZABLE`. |
| **Retry Logic** | Detect serialization failures/deadlocks → retry with limited attempts. |
| **Bulk Operations** | Report exports and offline sync go through BullMQ to avoid blocking transactional tables. |

---

## 12. Offline Sync Protocol

Clients sync via `/sync/offline-actions`. Each action payload:

```json
{
  "action_id": "<client-generated UUID>",
  "timestamp": "<ISO 8601>",
  "entity": "<entity-name>",
  "data": { }
}
```

**Server behavior:**
1. Validate payload + authenticate user.
2. Check idempotency map `(user_id, action_id)`.
3. If new: apply in order by timestamp + commit.
4. If duplicate: return previous result without reapplying.
5. Conflict resolution: last-write-wins by timestamp for non-critical; server authority for financial data.
6. Return per-item result array (success / validation error / conflict) for client to display.

All sync operations are logged in `audit_logs`. Client-side failures (conflict/validation) are returned in the sync response.

---

## 13. Testing Strategy

| Layer | Coverage | Tools |
|---|---|---|
| **Unit Tests** | ~70% — services, validators, state transitions, ledger math | Jest |
| **Integration Tests** | ~20% — API endpoints with realistic scenarios (success + failure) | Supertest + Jest + Dockerized Postgres |
| **End-to-End Tests** | ~10% — critical happy paths (signup → SHG → savings → request → approval) | Supertest |
| **Negative Tests** | Invalid access, SQL injection attempts, oversized payloads, idempotency, concurrency | Jest + property-based tests |
| **Load / Stress Tests** | 1,000+ concurrent requests to validate scaling | k6 / Artillery |

**CI Rules:**
- Tests run on every PR.
- Build fails if coverage < 80%.
- Mock all external services (email, SMS).

---

## 14. Negative Test Matrix

| Scenario | Expected HTTP Response |
|---|---|
| Expired JWT or no auth | `401 Unauthorized` |
| Wrong role for endpoint | `403 Forbidden` |
| Cross-SHG access (tenant leak) | `403 Forbidden` |
| SQL injection attempt in input | `400 Bad Request` (caught by validation) |
| Duplicate POST (same key + same payload) | `200 OK` (idempotent) |
| Duplicate POST (same key + different payload) | `409 Conflict` |
| Savings entry causes balance < 0 | `400 Bad Request` |
| Leader approves request twice | `400 Bad Request` (invalid state transition) |
| Admin approves before Leader | `400 Bad Request` |
| FPO accessing non-consented SHG data | `403 Forbidden` |
| Stock update by non-STOCK_HANDLER | `403 Forbidden` |
| Reduce stock below 0 | `400 Bad Request` |
| Payment failure after stock deduction | Full transaction rollback; no partial effects |
| Offline sync: duplicate action | Applied once only (idempotent) |
| Rate limit exceeded | `429 Too Many Requests` |

> All negative cases must be covered by unit or integration tests. Concurrent-request tests required for race condition detection.

---

## 15. Security Controls Summary

| Control | Implementation |
|---|---|
| **JWT / Tokens** | Short-lived JWT + rotating refresh tokens. Immediate revocation on logout or token reuse. |
| **RBAC & Tenant Checks** | Enforced server-side (middleware + service), never client-side only. |
| **Rate Limiting** | Redis-backed sliding window via `express-rate-limit` with Redis store. |
| **Input Validation** | Zod schemas on all inputs; reject illegal/oversized content. |
| **Helmet / CORS** | Helmet safe headers. Strict CORS origin whitelist. |
| **HTTPS Only** | TLS enforced; HSTS header. |
| **Token Misuse Detection** | Track refresh token use. On reuse or theft → invalidate all user sessions. |

> Standards: OWASP REST Security Cheat Sheet · OWASP Top-10 API Security Risks.

---

## 16. Audit & Compliance

| Item | Detail |
|---|---|
| **Audit Trails** | Immutable `audit_logs` for all security-relevant actions (logins, role changes, approvals, deletions). |
| **GDPR / Consent** | Store consents with timestamps. Support data export/deletion requests. Anonymize on request. |
| **PII in Logs** | Never log raw PII. Mask sensitive data (e.g. last 4 digits of phone number). |
| **Data Residency** | Tag data with location. Backup location aligned with compliance requirements. |

---

## 17. Deployment & DevOps

| Item | Detail |
|---|---|
| **Containerization** | Dockerfile for Node API. Docker Compose includes Postgres, Redis, MinIO. Config via `.env`. |
| **Configuration** | 12-factor app pattern. Separate configs for dev / staging / prod. |
| **CI/CD** | GitHub Actions / GitLab CI: lint → test → build Docker image → push to registry → deploy (K8s or VM). |
| **Health Checks** | `/health` returns `200` if DB and Redis are reachable (used by K8s probes). |
| **Migrations** | Prisma Migrate. Run migrations at deploy time via CI/CD. |
| **Zero-Downtime** | Rolling deploy strategy; minimum one instance always available. |

---

## 18. Monitoring & Alerting

| Item | Detail |
|---|---|
| **Metrics** | Prometheus endpoint (`/metrics`): HTTP durations, DB query times, queue lengths. Grafana dashboards. |
| **Logging** | Centralized log aggregation (ELK or CloudWatch). Critical events logged for audit. |
| **Alerts** | Error rate > 1%/min · Request latency above threshold · DB replication lag > 5s · Redis memory high · BullMQ stuck jobs or retry storms |
| **Uptime** | External uptime monitor pings `/health` endpoint. |

---

## 19. Migration & Backward Compatibility

| Item | Detail |
|---|---|
| **API Versioning** | All endpoints prefixed `/v1`. Future breaking changes introduced under `/v2` with deprecation notice. |
| **Database Migrations** | Zero-downtime techniques (add columns before deploying code). Migrations retained for rollback support. |
| **Feature Flags** | New features (e.g. offline sync) toggled via feature flags for gradual rollout. |

---

## 20. Implementation Milestones

| # | Milestone | Deliverables | Estimate |
|---|---|---|---:|
| 1 | **Core Setup** | Project scaffold, Docker, DB schema, Auth | 1 week |
| 2 | **User / Role & SHG** | User API, SHG creation, member management | 2 weeks |
| 3 | **Savings & Ledger** | Savings API, balance calculation, audit | 1.5 weeks |
| 4 | **Request Flows** | Request API, approval state machines | 1 week |
| 5 | **FPO Integration** | FPO API, consent linking, data visibility | 1 week |
| 6 | **Products / Stock** | Product API, stock ledger, role checks | 1.5 weeks |
| 7 | **Transactions** | Transaction API, atomic DB flows | 2 weeks |
| 8 | **Reporting** | Aggregation endpoints, CSV/PDF export job | 1.5 weeks |
| 9 | **Notifications** | BullMQ setup, email/SMS tasks | 1 week |
| 10 | **Testing & QA** | Unit/integration tests, security audits | 2 weeks |
| 11 | **Deployment Setup** | CI/CD pipeline, monitoring, backups | 1 week |

**Total Estimated Duration: ~13 weeks**

Each milestone includes code review and documentation. The team must review OWASP and Prisma documentation during development to ensure compliance.

---

## References

| Source | Relevance |
|---|---|
| OWASP REST Security Cheat Sheet | Security, input validation, error handling guidelines |
| OWASP Top-10 API Security Risks 2023 | Auth, rate limiting, RBAC enforcement |
| PostgreSQL MVCC & Indexing Docs | Concurrency control, transaction isolation levels |
| Redis Rate-Limiting Patterns | Sliding window rate limiting implementation |
| RFC for Idempotency-Key Header | Idempotency implementation for offline sync |
| Android Offline Sync Best Practices | Offline-first conflict resolution patterns |
| Multi-Tenant Architecture Patterns | Shared DB with tenant discriminator approach |
| Prisma ORM Documentation | Soft deletes, typed queries, migrations |
| BullMQ Documentation | Job queues for notifications and report exports |
