import prisma from '../../config/db';

export class AuditRepository {
  /**
   * Write a new audit log entry.
   * Maps to 'Audit Log' node in the architecture diagram.
   */
  async log(data: {
    userId: string;
    tenantId: string;
    action: string;   // e.g. CREATE, UPDATE, DELETE, APPROVE, REJECT
    entity: string;   // e.g. Loan, SHG, Transaction
    entityId: string;
    oldValue?: Record<string, any>;
    newValue?: Record<string, any>;
  }) {
    return prisma.auditLog.create({
      data: {
        userId: data.userId,
        tenantId: data.tenantId,
        action: data.action,
        entity: data.entity,
        entityId: data.entityId,
        oldValue: data.oldValue ?? undefined,
        newValue: data.newValue ?? undefined,
      },
    });
  }

  /**
   * Fetch audit logs for a tenant with optional filters.
   */
  async findAll(tenantId: string, filters: {
    userId?: string;
    entity?: string;
    action?: string;
    from?: Date;
    to?: Date;
    skip?: number;
    take?: number;
  } = {}) {
    const { userId, entity, action, from, to, skip = 0, take = 50 } = filters;
    return prisma.auditLog.findMany({
      where: {
        tenantId,
        ...(userId && { userId }),
        ...(entity && { entity }),
        ...(action && { action }),
        ...(from || to
          ? {
              timestamp: {
                ...(from && { gte: from }),
                ...(to && { lte: to }),
              },
            }
          : {}),
      },
      include: {
        user: { select: { id: true, name: true, mobile: true } },
      },
      orderBy: { timestamp: 'desc' },
      skip,
      take,
    });
  }

  async count(tenantId: string, filters: { userId?: string; entity?: string; action?: string } = {}) {
    return prisma.auditLog.count({
      where: {
        tenantId,
        ...(filters.userId && { userId: filters.userId }),
        ...(filters.entity && { entity: filters.entity }),
        ...(filters.action && { action: filters.action }),
      },
    });
  }
}

export const auditRepository = new AuditRepository();
export default auditRepository;
