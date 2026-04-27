import prisma from '../../config/db';

export interface AuditLogInput {
  actorId: string;
  tenantId: string;
  action: string;   // CREATE | UPDATE | DELETE | APPROVE | REJECT | LOGIN | LOGOUT | REVOKE
  entity: string;   // SavingLedger | Transaction | Request | SHG | User | FPO | StockLedger
  entityId: string;
  before?: Record<string, any> | null;
  after?: Record<string, any> | null;
}

/**
 * Centralized audit logger. Call this after every write operation.
 * Maps to the 'Audit Log' node — track EVERYTHING.
 */
export async function logAudit(input: AuditLogInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.actorId,
        tenantId: input.tenantId,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        oldValue: input.before ?? undefined,
        newValue: input.after ?? undefined,
      },
    });
  } catch {
    // Audit must never break the main flow — log silently
    console.error('[AuditLog] Failed to write audit entry:', input);
  }
}

/**
 * Helper to build a safe before/after diff — strips sensitive fields.
 */
const SENSITIVE = new Set(['password', 'token', 'otp', 'secret', 'pin']);

export function sanitizeForAudit(obj: Record<string, any>): Record<string, any> {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k, SENSITIVE.has(k) ? '[REDACTED]' : v])
  );
}
