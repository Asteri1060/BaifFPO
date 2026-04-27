# PRD: SHG + FPO Management Platform API

## Executive Summary  
This document defines the **Product Requirements** for a production-grade backend API supporting Self Help Groups (SHGs) and Farmer Producer Organizations (FPOs). It covers all modules (Auth, Users/Roles, SHG, Savings, Requests, FPO, Products/Stock, Transactions, Beneficiary tracking, Reports, Notifications, Audit) and their interactions. The API must be **Hindi-first, offline-capable, multi-tenant, secure, and scalable**. We follow industry best practices (OWASP, PostgreSQL, Redis, BullMQ, Prisma). The goal is a **deployable, maintainable backend** with rigorous validation, logging, and audit trails. Success will be measured by system reliability, performance (meeting SLAs), security (no OWASP Top-10 issues), and user adoption/retention among SHGs/FPOs.

## Goals & Success Metrics  
- **Data Integrity:** No lost or corrupted transactions; full auditability.  
- **Performance:** API latency <200ms for common queries; support 1000 concurrent users.  
- **Reliability:** 99.9% uptime; automatic failover.  
- **Security:** No OWASP Top-10 vulnerabilities; 100% auth attempts logged【12†L409-L417】.  
- **Adoption:** Onboard ≥50 SHGs and 5 FPOs in first 6 months.  
- **Compliance:** GDPR/SPOC-ready (data retention policies, soft deletes).  

Key metrics include error rates, average response time, database query performance (indexed queries), and audit log completeness.  

## Target Users & Personas  
- **Admin:** Central authority who manages SHGs/FPOs, approves requests.  
- **SHG Leader/Treasurer:** Creates SHG, invites members, manages savings.  
- **SHG Sub-Leader/Member:** Submits savings entries, loan/input/training requests.  
- **FPO Admin/Staff:** Onboards FPO, connects with SHGs, manages products & transactions.  
- **Stock Handler:** Updates product inventory.  

Each persona has role-based access to specific modules. For example, only an SHG Leader can create the group and approve member requests, and only a Stock Handler can adjust inventory levels.

## Scope

**In-Scope:** Auth (JWT+Refresh), User/Role management, SHG management (create, add members, roles), Savings ledger, Request workflows (Loan/Input/Training), FPO management (onboarding, linking), Product catalog & stock, Transactions (purchase/sale/payment), Beneficiary tracking, Reports (exportable), Notifications (via BullMQ), Auditing.

**Out-of-Scope:** UI/Frontend, blockchain, AI features, external marketplace integration, payments gateway (assume manual payment tracking). 

---

## Functional Requirements

### 1. Auth Module  
- **Login:** Supports OTP and/or password. Issues short-lived JWT access tokens (5–15 min) and long-lived refresh tokens (rotate on use)【1†L311-L319】.  
- **Token Rotation:** On refresh, revoke old refresh token, issue new pair【1†L311-L319】. Detect reuse of a revoked token (revoke all sessions).  
- **RBAC:** Roles (ADMIN, SHG_LEADER, SHG_TREASURER, FPO_ADMIN, etc.) define permissions【32†L372-L380】【42†L591-L599】. Middleware enforces role-based access; backend services enforce tenant checks (e.g. *“user.shg_id must equal target.shg_id”*).  
- **Multi-Device Sessions:** Track active tokens per user (device/IP); allow “logout all”. Detect unusual logins (new location) and require re-authentication.  
- **Token Storage:** Access token in memory; refresh token as secure httpOnly cookie. CSRF protection if stored in cookie.  

### 2. User & Role System  
- **User Management:** CRUD for users. Uniqueness on key fields (email/phone). Email/phone verified at creation.  
- **Roles & Hierarchy:** Assign multiple roles per user (via linking table). Roles include SHG Leader, Sub-Leader, Member, Treasurer, FPO Admin, Stock Handler, etc. An SHG Leader or Admin can assign roles.  
- **Permissions:** Define at resource level. E.g. only SHG_LEADER can add members, only FPO_ADMIN can add products. All endpoints check both authentication and role authorization【32†L372-L380】【42†L545-L553】.  
- **Cross-Tenant Protection:** A user cannot operate on another SHG/FPO’s data. Every query is filtered by the user’s tenant ID (SHG or FPO ID) on the server side【32†L372-L380】【42†L545-L553】.  

### 3. SHG Module  
- **Create SHG:** Admins or SHG Leaders can create a new SHG record (name, location, purpose).  
- **Add Members:** SHG Leader invites members by phone/email. Invitation workflow (accept via OTP). Prevent duplicate members (unique phone+shg_id)【8†L147-L150】【26†L52-L61】.  
- **Assign Roles:** Leader can assign Sub-Leaders, Treasurer. Only one Leader per SHG (create replace workflow when leader leaves).  
- **Membership Ledger:** Each member record includes status (active/inactive) and audit fields. Soft-deletes on members (mark deleted_at).  
- **Edge Cases:** Prevent adding the same person twice (unique constraint); require removal of old leader only after new leader assigned. 

### 4. Savings Ledger  
- **Entries:** Treasurer logs contributions (credit) or withdrawals (debit) per member. Each entry has: {member_id, amount, type (CREDIT/DEBIT), source (cash/bank), timestamp}.  
- **Balance Calculation:** Member balance = sum of credits-debits. SHG total savings = sum of all member balances. Balances computed, not directly stored (immutable ledger entry model).  
- **Immutability:** Once entered, ledger entries are never modified or deleted (only soft delete flag) to preserve history【24†L246-L254】. Reversals create new opposite-type entries.  
- **Concurrency Control:** Use DB transactions and `SELECT … FOR UPDATE` on the member’s balance row to prevent race conditions【15†L108-L117】【16†L0-L4】.  
- **Idempotency:** Clients must send an `Idempotency-Key` header for offline/dup protection【24†L246-L254】. If the server sees a duplicate key, it returns the original result.  
- **Negative Tests:** Prevent balance < 0. Reject double submissions (same idempotency key or receipt).  

### 5. Request System (Loan/Input/Training)  
- **Submission:** SHG Member creates a request specifying type (LOAN/INPUT/TRAINING), amount, description. Status set to `PENDING_LEADER`.  
- **Approval Workflow:** 
  - Leader reviews → can `approve` or `reject`. If approved, status → `PENDING_ADMIN`; if rejected, `REJECTED`.  
  - Admin reviews `PENDING_ADMIN` → can `final approve` (status→`APPROVED`) or `reject` (→`REJECTED`).  
- **State Machine:** Valid transitions only. E.g., Admin cannot approve if Leader hasn’t (rejecting moves to REJECTED state)【32†L372-L380】【42†L591-L599】.  
- **Timeout/Escalation:** Auto-escalate if leader idle >48h (not mandatory, but recommended to avoid stale requests).  
- **Duplicate Prevention:** Unique constraint `(user_id, type, status=PENDING_*)` to avoid repeating a pending request. Reject attempts to resubmit identical pending request.  
- **Audit:** All state changes are logged in `audit_logs`. Notifications queued on final approve/reject.  

### 6. FPO Module  
- **FPO Onboarding:** Admin/FPO_Admin can create an FPO entity (name, location, products offered).  
- **Connect SHGs:** SHG Members can send consent requests to link their SHG with an FPO. Store consent record (timestamp, accepted=true). FPO/Admin approves connection.  
- **Data Sharing:** After consent, linked SHG member data (basic profile, maybe aggregated savings) is viewable by FPO Admin. No data transfer beyond consent-scope. Members can revoke consent (disconnect).  
- **Membership Visibility:** FPO can query connected SHGs/members. All such queries filter by consent flag. Unauthorized FPO access is blocked【20†L25-L33】.  

### 7. Product & Stock Module  
- **Product Catalog:** 
  - SHG product: Created by SHG Leader (e.g. local produce, handicraft) with fields (name, category, price).  
  - FPO product: Created by FPO Admin. Fields (name, type, unit price).  
- **Stock Handling:** Stock entries tracked via an immutable *stock_ledger* table: each change (quantity+, quantity−, reason) creates a record. Current stock is derived.  
- **Role Enforcement:** Only users with role `STOCK_HANDLER` (within FPO or SHG) can adjust stock or price【32†L372-L380】. Double-check in service layer to avoid privilege escalation.  
- **Validation:** Reject negative stock updates. If an update would cause stock <0, return error 400. Index on `product_id` for quick lookup.  

### 8. Transaction Module  
- **Transactions:** Represent purchases/sales of products. Fields: `{id, shg_id, product_id, fpo_id, member_id (who sold/bought), quantity, unit_price, total_price, status, created_at}`.  
- **Atomicity:** Each transaction (purchase or sale) is a DB transaction: insert transaction, insert transaction_items, update stock (decrement), create payment record (if needed) – all in one `BEGIN/COMMIT` to avoid partial state【15†L108-L117】.  
- **Payment Status:** Track as enum {PENDING, PARTIAL, COMPLETED, FAILED, REFUNDED}. Only mark COMPLETED when funds are confirmed.  
- **Inventory Check:** Before commit, ensure stock >= quantity. If insufficient, rollback and respond 409 Conflict【42†L571-L579】.  
- **Concurrency:** Use `SELECT … FOR UPDATE` on stock row during transaction to serialize concurrent updates【15†L108-L117】.  
- **Idempotency:** For external input (e.g. FPO buying products), expect an `Idempotency-Key` header. If same transaction key is seen, return previous response【24†L246-L254】.  
- **Failure Handling:** If payment fails after stock deducted, rollback entire transaction. Use a compensating job/alert if partial failure.  

### 9. Beneficiary Tracking  
- **Records:** After each approved transaction (sale/purchase), mark beneficiaries: e.g., `{fpo_id, shg_id, member_id, transaction_id, benefit_type}`, to later compute impact.  
- **Aggregation:** Maintain daily/weekly summaries per SHG and FPO for reporting. Stored in denormalized tables or materialized views.  

### 10. Reports  
- **Types:** Savings report, Transaction report, Inventory report, Beneficiary report. Filterable by date range, SHG/FPO, members, etc.  
- **Data Source:** By default, real-time from DB (with indexes). For heavy reports, use Redis caching or pre-aggregated snapshots.  
- **Export:** Ability to export as CSV/PDF via background job (BullMQ). Bulk data goes through jobs to avoid blocking API.  
- **Cache:** If same report requested frequently, cache JSON result in Redis. Invalidate/refresh on underlying data change.  

### 11. Notifications  
- **Channels:** Email/SMS/push via external services. Use BullMQ to queue notification jobs (e.g. request approved, transaction completed).  
- **Failure Retry:** Retries configured with exponential backoff. Failures logged and alerted.  

### 12. Audit & Logging  
- **Audit Logs:** Every sensitive action (financial updates, approvals, role changes, deletions) writes to `audit_logs` table: `{actor_id, action, entity, before, after, timestamp}`【12†L409-L417】. Tamper-proof (append-only).  
- **Security Logging:** Log all auth events, invalid attempts, token refreshes, rate limit triggers. Format as JSON with structured fields (“when, where, who, what”【12†L409-L417】).  
- **Monitoring Alerts:** Unexpected errors or suspicious patterns (excessive failed logins, repeated input validation errors) should trigger alerts. 

---

## Non-Functional Requirements

### Security  
- **Authentication:** JWT access tokens (short TTL, e.g. 15m) + rotating refresh tokens (invalidate on use)【1†L311-L319】. JWT secrets stored securely (not in code).  
- **Authorization:** RBAC on every endpoint; enforce checks in both middleware and service logic【32†L372-L380】【42†L545-L553】.  
- **Input Validation:** All inputs validated with Zod/Joi. Reject unexpected fields or invalid formats (e.g. string length, number ranges)【32†L389-L397】.  
- **Injection Protection:** Use parameterized queries via Prisma. Sanitize any dynamic SQL fragments.  
- **Rate Limiting:** Global rate limiting via Redis to prevent abuse. Use sliding window algorithm (e.g. Redis sorted sets)【8†L147-L150】. Only auth endpoints or high-value actions (login, requests) may have stricter limits.  
- **Helmet & CORS:** Use Helmet to set safe HTTP headers (disable client-side caching on sensitive endpoints)【42†L599-L607】. Configure CORS strictly: disable entirely if not needed; otherwise whitelist exact origins【42†L545-L553】.  
- **HTTPS:** Enforce TLS for all traffic. Secure cookies for refresh token. HSTS header.  
- **CSRF:** If using cookies, apply CSRF tokens on state-changing operations. Otherwise store tokens in localStorage.  
- **Content Security:** Only serve `application/json` to avoid MIME sniffing.  
- **OWASP Compliance:** Follow OWASP REST guidelines (input validation, safe error messages)【32†L389-L397】【32†L453-L459】.  

### Performance & Scalability  
- **Horizontal Scaling:** App is stateless; can run multiple Node.js instances behind load balancer. Redis and BullMQ allow scaling workers.  
- **Caching:** Use Redis for session store, rate-limit counters, and cache frequent queries (e.g. dashboards, reports) to reduce DB load.  
- **Indexing:** Create indexes on foreign keys (user_id, shg_id, fpo_id) and common filters【26†L52-L61】【28†L98-L107】. For example, index `transactions(shg_id)`, `savings_ledger(member_id)`, `requests(status, shg_id)`.  
- **Pagination:** All list endpoints must support pagination (limit/offset or cursor).  
- **CDN/Gateways:** If file uploads (e.g. product images) are used, serve via S3/MinIO + CDN.  

### Availability & Reliability  
- **Health Check:** `/health` endpoint returns status of API and DB connectivity. Kubernetes liveness/readiness probes use it.  
- **High Availability:** Use managed Postgres with replicas; set up auto-failover. Redis cluster with replication. BullMQ queue with redundancy.  
- **Backups:** Automated DB backups daily + WAL archiving for PITR【24†L246-L254】. Redis snapshot or replication backups.  
- **Data Retention:** Soft deletes with `deleted_at`. Purge or anonymize old data as per policy. Use time-based retention for logs/backups.  

### Observability & Logging  
- **Structured Logging:** Use Pino for JSON logs. Include context: request ID, user ID, endpoint, timing. No sensitive data in logs【12†L409-L417】.  
- **Monitoring:** Expose `/metrics` for Prometheus (request count, error count, latency). Use Grafana dashboards.  
- **Error Tracking:** Integrate with Sentry (or equivalent) to capture uncaught exceptions.  
- **Alerts:** Set alerts for high error rates, high latency, low free disk, queue backlog.  

### Backups & Data Retention  
- **Backup Strategy:** Full daily backups + WAL archiving. Retain backups per policy (e.g. GFS: 7 daily, 4 weekly, 12 monthly)【38†L53-L61】. Test restores regularly.  
- **Retention Policy:** Keep recent data hot (e.g. 30 days), archive older (e.g. to Glacier). GDPR: be able to delete or anonymize user data upon request.  
- **Immutable Archives:** For compliance, consider write-once backup (S3 Object Lock) for audit logs/backups【38†L127-L135】.  

### Multi-Tenancy  
- **Data Isolation:** Use a shared database with a *tenant discriminator* (e.g. `shg_id` or `fpo_id` column on each table)【34†L122-L130】. All queries include `WHERE tenant_id = current_tenant`.  
- **Security:** Each tenant’s data is logically isolated; no cross-query leakage. Libraries like `acts_as_tenant` can enforce this join automatically.  
- **Scaling Option:** If needed, schema-per-tenant could be used, but given hundreds of SHGs, single schema with tenant key is simpler【34†L122-L130】.  

### Offline Sync  
- **Client Sync:** Clients queue changes offline (e.g. local SQLite). On reconnect, send batched requests to API endpoints. Each change includes a unique `idempotency_key`【24†L246-L254】 and `timestamp`.  
- **Server Handling:** Use idempotency keys to avoid duplicates. Implement conflict resolution on server: e.g. compare timestamps, apply “last-write-wins” for non-critical updates【20†L25-L33】. For financial data (savings, transactions), server is source of truth – conflicts resolved by rejecting out-of-order entries.  
- **Sync API:** Endpoints accept bulk arrays; process in transaction. On failure of any item, respond with detailed errors for client.  

---

## Data Model Overview  

| Table               | Key Fields / FKs                      | Constraints / Indexes                                 | Soft Delete / Audit    |
|---------------------|---------------------------------------|-------------------------------------------------------|------------------------|
| **users**           | id (PK), name, email, phone, password  | UNIQUE(email), UNIQUE(phone), INDEX(role_id), etc.    | `deleted_at` timestamp; `created_at`, `updated_at`, `created_by` audit columns. |
| **roles**           | id, name                              | UNIQUE(name)                                          |  `deleted_at`? (rarely deleted) |
| **user_roles**      | user_id (FK users), role_id (FK roles)| PK(user_id, role_id); INDEX(user_id), INDEX(role_id)  | N/A                  |
| **shgs**            | id, name, location, created_by (user) | UNIQUE(name), INDEX(created_by)                       | `deleted_at`, audit columns   |
| **shg_members**     | id, shg_id (FK), user_id (FK)         | UNIQUE(shg_id, user_id), INDEX(shg_id), INDEX(user_id)| `deleted_at`, `joined_at`    |
| **savings_ledger**  | id, shg_id (FK), member_id (FK), type (C/D), amount, entry_time | INDEX(shg_id), INDEX(member_id)                       | No updates; immutable ledger (only soft-delete) |
| **requests**        | id, shg_id (FK), user_id (FK), type, status, created_at | INDEX(shg_id), INDEX(status)                          | `deleted_at`; audit trail    |
| **approvals**       | id, request_id (FK), user_id (FK), role, action, timestamp | INDEX(request_id)                                     |  |
| **fpos**            | id, name, location, created_by (user) | UNIQUE(name), INDEX(created_by)                       | `deleted_at` |
| **connections**     | id, shg_id (FK), user_id (FK), fpo_id (FK), consent_given | UNIQUE(shg_id, fpo_id), INDEX(fpo_id)                 | `revoked_at` if consent removed  |
| **products**        | id, owner_type (enum: SHG/FPO), owner_id (FK), name, unit_price | INDEX(owner_id), INDEX(name)                      | `deleted_at` |
| **product_stock**   | id, product_id (FK), change_qty, reason, timestamp | INDEX(product_id)                                     | immutable ledger        |
| **transactions**    | id, shg_id (FK), fpo_id (FK), member_id (FK), total_amount, status, created_at | INDEX(shg_id), INDEX(fpo_id), INDEX(status) |  `deleted_at` |
| **transaction_items** | id, transaction_id (FK), product_id (FK), quantity, price  |                                                      |                        |
| **beneficiaries**   | id, transaction_id (FK), member_id (FK), fpo_id (FK), benefit_date | INDEX(fpo_id), INDEX(member_id)                      |                        |
| **reports**         | id, type, parameters (JSON), data (BLOB/JSON), created_at    | INDEX(type)                                           |                        |
| **notifications**   | id, user_id (FK), type, payload (JSON), status, sent_at      | INDEX(user_id), INDEX(status)                        |                        |
| **audit_logs**      | id, actor_id (FK users), action, entity, entity_id, details (JSON), timestamp | INDEX(actor_id), INDEX(entity)       | (immutable)            |

All foreign keys have `ON DELETE CASCADE` where appropriate. Most tables include `created_at`, `updated_at`, `created_by` audit fields. Soft deletes use `deleted_at TIMESTAMP NULL` plus always adding `WHERE deleted_at IS NULL` in ORM queries (enforced at Prisma or DB view level)【6†L25-L33】. We include indexes on all commonly filtered columns (shg_id, fpo_id, status flags)【26†L52-L61】【28†L72-L81】. 

---

## API Surface Summary  

| Method | Path                     | Auth         | Input (brief)                | Output (brief)            |
|--------|--------------------------|--------------|------------------------------|---------------------------|
| `POST`   | `/auth/login`            | Public       | {phone/email, password/otp}  | {accessToken, refreshToken, user} |
| `POST`   | `/auth/refresh`          | Bearer       | {refreshToken cookie}        | New tokens               |
| `GET`    | `/users/me`             | Bearer       | –                            | User profile             |
| `POST`   | `/users`                | ADMIN        | {name, email, phone, ...}    | Created user            |
| `PATCH`  | `/users/:id`            | RBAC/Admin   | (fields to update)           | Updated user           |
| `POST`   | `/shgs`                 | ADMIN/SHG_LEADER | {name, ...}               | Created SHG            |
| `GET`    | `/shgs/:id`             | Auth+RBAC    | –                            | SHG details + members   |
| `POST`   | `/shg/:id/members`      | SHG_LEADER   | {userId}                     | Added member           |
| `PATCH`  | `/shg/:id/members/:mid` | SHG_LEADER   | {role}                       | Updated member role    |
| `POST`   | `/savings`              | TREASURER    | {memberId, type, amount}     | Ledger entry created   |
| `GET`    | `/savings/ledger`       | Auth         | Query params (date range, member) | List of entries    |
| `POST`   | `/requests`             | MEMBER       | {type, amount, reason}       | Request (PENDING_LEADER) |
| `PATCH`  | `/requests/:id/approve` | SHG_LEADER   | –                            | {status: PENDING_ADMIN} |
| `PATCH`  | `/requests/:id/final-approve` | ADMIN | –                      | {status: APPROVED}      |
| `PATCH`  | `/requests/:id/reject`  | LEADER/ADMIN | –                            | {status: REJECTED}      |
| `POST`   | `/fpos`                 | ADMIN/FPO_ADMIN | {name, location, ...}     | Created FPO            |
| `POST`   | `/fpos/:id/connect`     | MEMBER/SHG_LEADER | {shg_id}                 | {status: PENDING_CONSENT} |
| `POST`   | `/products`             | SHG_LEADER/FPO_ADMIN | {ownerId, name, price} | New product            |
| `PATCH`  | `/products/:id/stock`   | STOCK_HANDLER| {change_qty, reason}         | {new_stock_level}      |
| `POST`   | `/transactions`         | FPO_ADMIN/FPO_STAFF | {shg_id, items:[{productId, qty}], paymentInfo} | {transactionId, status} |
| `GET`    | `/transactions`         | Auth+RBAC    | Query params (filters)       | List of transactions   |
| `GET`    | `/reports/savings`      | Auth+RBAC    | {shg_id,dateRange}           | Aggregated report data |
| `GET`    | `/reports/transactions` | Auth+RBAC    | {fpo_id,dateRange}           | Transaction report      |
| `GET`    | `/reports/beneficiaries` | Auth+RBAC   | {shg_id, dateRange}         | {totalBeneficiaries}    |

*Auth*: `Bearer <accessToken>` for all protected endpoints. Validate role in middleware【42†L545-L553】. Return proper HTTP codes (e.g. 401 for no auth, 403 for no permission)【42†L590-L599】. Reject malformed or unauthorized requests with generic errors【32†L453-L459】.  

---

## Workflows & State Machines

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

```mermaid
flowchart LR
  subgraph TransactionFlow["Transaction (Purchase/Sale) Flow"]
    U[FPO initiates purchase] --> S[Check Stock]
    S -->|Insufficient| F1[Fail Transaction]
    S -->|Available| C[Create Transaction (DB Tx)]
    C --> D[Deduct Stock (FOR UPDATE)]
    D --> P[Record Payment Info]
    P --> B[Update Beneficiaries]
    B --> Q2[Queue notifications/audit]
    Q2 --> E[Transaction Completed]
  end
```

```mermaid
flowchart LR
  subgraph OfflineSync["Offline Sync Protocol"]
    C1[Client collects offline actions]
    C1 -->|Attach Idempotency-Key & Timestamp| S2[Sync Endpoint]
    S2 --> V[Validate payload, auth user]
    V --> DB1[Begin DB transaction]
    DB1 --> A1[Apply each action idempotently]
    A1 --> DB2[Commit]
    DB2 --> R2[Return results to client]
  end
```

---

## Data Model (ER Diagram)  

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

*Legend:* Crow’s foot denotes “one-to-many”. E.g. one SHG has many *shg_members*, many *savings_ledger* entries, many *requests*. Soft deletes implemented via `deleted_at` columns on all entities. Audit fields included on each (created_by, timestamps)【12†L409-L417】【6†L25-L33】.

---

## Error Handling & Idempotency  
- **Validation Errors:** Return `400 Bad Request` with details. Log the invalid input event for security monitoring【12†L349-L358】.  
- **Conflict:** For duplicate or business-rule conflicts (e.g. double-spend, idempotency reuse), return `409 Conflict`. E.g. sending a used Idempotency-Key with different payload → 422 or 409【24†L288-L296】.  
- **Not Found:** `404 Not Found` for missing resources; do not reveal if a resource exists to unauthorized user.  
- **Rate Limit:** `429 Too Many Requests` when rate limiter triggers【42†L599-L607】.  
- **Server Errors:** `500 Internal Server Error` on unexpected issues, but do **not** leak stack traces or internal details【42†L599-L607】. Use a generic error JSON per RFC 7807 (Problem Details).  

All write endpoints (POST/PATCH) should be idempotent or use idempotency keys. For financial actions or offline sync, clients must supply a unique key. The server stores each key per user action【24†L246-L254】. On replay with same key, return cached response. If key is reused with different payload, return `409 Conflict`【24†L246-L254】.

---

## Concurrency & Transaction Strategy  
- **Transactions:** Use PostgreSQL ACID transactions for multi-step operations (e.g. saving plus stock update plus payment)【15†L108-L117】.  
- **Row-Level Locks:** Use `SELECT ... FOR UPDATE` on critical rows (balances, stock) to serialize concurrent modifications【15†L108-L117】. Avoid long-held transactions to reduce contention.  
- **Isolation Level:** Default Read Committed is sufficient, but critical flows (e.g. transactions) can use `SERIALIZABLE` if needed for full consistency【15†L108-L117】.  
- **Retry Logic:** In code, detect serialization failures or deadlocks and retry the transaction (with limited attempts).  
- **Bulk Operations:** Large report exports or offline sync should queue background jobs to avoid blocking transactional tables.  

---

## Testing Strategy

- **Unit Tests:** Cover services/validators with edge cases. E.g. savings ledger math, request state transitions. Achieve ~70% of tests.  
- **Integration Tests:** Use a test database (Prisma SQLite or Postgres via Testcontainers). Test API endpoints with realistic scenarios (successful flows and failures). Use Supertest/Jest.  
- **End-to-End Tests:** A few high-level flows (signup → create SHG → savings → request → approval). Focus on happy-path; negative paths covered by unit/integration tests【22†L79-L85】. Maintain ~10% E2E to catch system integration issues.  
- **Negative Tests:** Explicit tests for invalid access (wrong role, cross-SHG), input validation (SQL injection attempts, oversized payloads), idempotency (duplicate submissions), concurrency (two simultaneous savings). Use property-based tests for invariants (e.g. ledger balance).  
- **Load/Stress Tests:** Simulate high concurrency (1000s of requests) to ensure scaling.  

Tools: Jest, Supertest for HTTP, Prisma’s in-memory SQLite for unit, Dockerized Postgres for integration. Mock external services (email/SMS). Automate tests in CI (run on PR). Collect coverage; fail build if coverage < 80%.  

_Citations for testing approach:_ Use a pyramid strategy: majority unit, integration for edge cases, limited E2E【22†L79-L85】【22†L53-L62】. Focus E2E on critical “happy paths”, negative logic via unit tests【22†L79-L85】.  

---

## Deployment & DevOps  
- **Containerization:** Dockerfile for Node API; Docker-Compose includes Postgres, Redis, optionally MinIO. Use environment variables (.env).  
- **Configuration:** Twelve-factor apps (config in env vars). Separate configs for dev/staging/prod.  
- **CI/CD:** Automated pipeline (GitHub Actions/GitLab CI): lint, tests, build Docker image, push to registry, deploy to Kubernetes or VM.  
- **Health Checks:** `/health` endpoint returns 200 if DB and Redis reachable.  
- **Migrations:** Manage schema with Prisma Migrate. Run migrations at deploy (CI/CD).  
- **Zero-Downtime:** Rolling deploy strategy; ensure at least one instance available.  

---

## Monitoring & Alerting  
- **Metrics:** Expose Prometheus metrics (HTTP request durations, DB query times, queue lengths).  
- **Logging:** Centralize logs (e.g. ELK or CloudWatch). Log critical events (login failures, approval events) for auditing.  
- **Alerts:** Set alerts on:
  - Error rate > 1% per minute  
  - Request latency > threshold  
  - DB replication lag > 5s  
  - Redis memory high  
  - BullMQ stuck jobs or retry storms  
- **Uptime:** Integrate with uptime monitor (ping health endpoint).  

---

## Migration & Backward Compatibility  
- **API Versioning:** Prefix endpoints with `/v1` so future changes can introduce `/v2`. Deprecate old versions with notice.  
- **Database Migrations:** Use zero-downtime migration techniques (add columns before deploying code). Keep old migrations to support rollback if needed.  
- **Feature Flags:** For new features (e.g. offline sync), use feature flags to toggle.  

---

## Security Controls (Summary)

- **JWT/Tokens:** Short-lived JWT, rotating refresh tokens, immediate revocation on logout or reuse【1†L311-L319】.  
- **RBAC & Tenant Checks:** Always enforce on server, not just client【32†L372-L380】.  
- **Rate Limiting:** As above, Redis-backed sliding window【8†L147-L150】.  
- **Input Validation:** Zod schemas on all inputs; reject illegal content【32†L389-L397】.  
- **Helmet/CORS:** Safe headers, strict CORS origins【42†L545-L553】.  
- **HTTPS Only:** Enforce TLS; HSTS header.  
- **Token Misuse Detection:** Track refresh token use. On reuse of a refresh token or token theft, invalidate all of user’s sessions.  

*References:* Follow OWASP REST security guidelines for API design and error handling【32†L389-L397】【42†L545-L553】. Use established libraries (e.g. express-rate-limit with Redis store)【8†L147-L150】.

---

## Audit & Compliance  
- **Audit Trails:** Immutable logs of security-relevant actions (logins, role changes, deletions)【12†L409-L417】.  
- **GDPR/Consent:** Store consents with timestamps. Data export/deletion requests handled via audit logs to remove/anonymize user data.  
- **Logging Personal Data:** Avoid storing raw PII in logs. If necessary (for tracing), mask sensitive parts (e.g. show last 4 digits of phone).  
- **Data Residency:** If needed, tag data with location. Backup location as per compliance.  

---

## Offline Sync Protocol

Clients sync via specialized endpoints (e.g. `/sync/offline-actions`). Each action payload includes: 
- `action_id` (client-generated UUID), 
- `timestamp`, 
- `entity`, 
- `data`.  
The server maintains an *idempotency map*: (user_id, action_id) → result. On first receipt, apply the change (in order by timestamp) using server-side merge rules. On duplicates, return previous success/failure without reapplying【24†L246-L254】. Conflict resolution uses **versioning**: each record has a `version` or `updated_at`; server applies “last write wins” based on timestamp【20†L25-L33】. For key data (financial), the server authority prevails (later updates rejected). All sync operations logged for audit. 

**Note:** Offline writes that fail (due to conflict or validation) should be returned in sync response so client can prompt user.

---

## Negative Test Matrix  

| Scenario                        | Expected Result                                     | 
|---------------------------------|-----------------------------------------------------|
| Expired JWT or no auth          | 401 Unauthorized【42†L599-L607】                      |
| Wrong role for endpoint         | 403 Forbidden【32†L372-L380】                        |
| Cross-SHG access (tenant leak)  | 403 Forbidden                                       |
| SQL injection attempt in input  | 400 Bad Request (caught by validation)【32†L389-L397】|
| Duplicate POST (same idempotency key) | 200 OK (idempotent)                         |
| Duplicate POST (different payload, same key) | 409 Conflict                           |
| Over-creating savings (balance negative) | 400 Bad Request                           |
| Leader approves twice          | 400 Bad Request (invalid state)                      |
| Admin approves without leader   | 400 Bad Request                                    |
| FPO accessing non-consented SHG | 403 Forbidden                                     |
| Stock update by non-handler    | 403 Forbidden                                       |
| Reduce stock below 0           | 400 Bad Request                                     |
| Payment failure after stock deduction | Transaction rollback (no partial effects)      |
| Offline sync: duplicate action | Not applied twice (idempotent)【24†L246-L254】       |
| Rate limiting exceeded          | 429 Too Many Requests【42†L599-L607】                |

Each negative case must be covered by tests (unit or integration). Test concurrent requests to the same resource to uncover race conditions.

---

## Implementation Milestones

| Milestone                 | Deliverables                               | Estimate |
|---------------------------|--------------------------------------------|---------:|
| **1. Core Setup**         | Project scaffold, Docker, DB schema, Auth   | 1 week  |
| **2. User/Role & SHG**    | User API, SHG creation, member mgmt         | 2 weeks |
| **3. Savings & Ledger**   | Savings API, ledger calculation, audit      | 1.5 weeks |
| **4. Request Flows**      | Request API, approval state machines        | 1 week  |
| **5. FPO Integration**    | FPO API, consent linking, data visibility   | 1 week  |
| **6. Products/Stock**     | Product API, stock ledger, role checks      | 1.5 weeks |
| **7. Transactions**       | Transaction API, atomic DB flows            | 2 weeks |
| **8. Reporting**          | Aggregation endpoints, CSV/PDF export job   | 1.5 weeks |
| **9. Notifications**      | BullMQ setup, email/SMS tasks               | 1 week  |
| **10. Testing & QA**      | Unit/integration tests, security audits     | 2 weeks |
| **11. Deployment Setup**  | CI/CD pipeline, monitoring, backups         | 1 week  |

_Total ~13 weeks._ Each milestone includes code review and documentation. The team should review OWASP and Prisma docs during development to ensure compliance【1†L311-L319】【24†L246-L254】【32†L389-L397】.

---

**References:** OWASP REST/Cheat Sheets for security and logging guidance【12†L409-L417】【32†L372-L380】; Postgres docs on MVCC and indexing for concurrency【15†L108-L117】【28†L72-L81】; Redis rate-limiting example【8†L147-L150】; Android offline sync best-practices【20†L25-L33】; official RFC for Idempotency-Key【24†L246-L254】; multi-tenant design patterns【34†L122-L130】. These inform the choices above and ensure a **production-ready, secure, and robust system**.