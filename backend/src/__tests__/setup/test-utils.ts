import { beforeAll, afterAll, beforeEach } from '@jest/globals';
import jwt from 'jsonwebtoken';
import prisma from '../../config/db';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

// Test data factories
export const factories = {
  async createTenant(overrides: Record<string, any> = {}) {
    return prisma.tenant.create({
      data: {
        name: overrides.name || 'Test Tenant',
        subdomain: overrides.subdomain || `test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        isActive: true,
        ...overrides,
      },
    });
  },

  async createUser(overrides: Record<string, any> = {}) {
    const tenantId = overrides.tenantId || (await this.createTenant()).id;

    // Remove nested relations from direct data spread to avoid Prisma error
    const { roles: _roles, tenantId: _tid, ...rest } = overrides;

    return prisma.user.create({
      data: {
        mobile: overrides.mobile || `+91987${Date.now().toString().slice(-7)}`,
        password: overrides.password || '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
        name: overrides.name || 'Test User',
        email: overrides.email || `test${Date.now()}@example.com`,
        tenantId,
        ...rest,
      },
      include: { roles: { include: { role: true } } },
    });
  },

  async createFarmer(overrides: Record<string, any> = {}) {
    const user = await this.createUser({ ...overrides });
    const tenantId = user.tenantId;
    let fpo = overrides.fpoId
      ? await prisma.fPO.findUnique({ where: { id: overrides.fpoId } })
      : null;

    if (!fpo) {
      fpo = await prisma.fPO.create({
        data: { name: 'Test FPO', tenantId },
      });
    }

    const farmer = await prisma.farmer.create({
      data: {
        userId: user.id,
        fpoId: fpo!.id,
        membershipId: `MEM${Date.now()}`,
      },
    });

    // Assign FARMER role
    const farmerRole = await prisma.role.findFirst({ where: { name: 'FARMER' } });
    if (!farmerRole) throw new Error('FARMER role not seeded — run db:seed first');
    await prisma.userRole.create({ data: { userId: user.id, roleId: farmerRole.id } });

    return { user, farmer, fpo };
  },

  async createSupplier(overrides: Record<string, any> = {}) {
    const user = await this.createUser({ ...overrides });

    const supplier = await prisma.supplier.create({
      data: {
        userId: user.id,
        companyName: overrides.companyName || 'Test Supplier Co.',
        // Template literal is intentional in original, use real timestamp instead
        gstNumber: overrides.gstNumber || `GST${Date.now()}`,
      },
    });

    const supplierRole = await prisma.role.findFirst({ where: { name: 'SUPPLIER' } });
    if (!supplierRole) throw new Error('SUPPLIER role not seeded — run db:seed first');
    await prisma.userRole.create({ data: { userId: user.id, roleId: supplierRole.id } });

    return { user, supplier };
  },

  async createBuyer(overrides: Record<string, any> = {}) {
    const user = await this.createUser({ ...overrides });

    const buyer = await prisma.buyer.create({
      data: {
        userId: user.id,
        companyName: overrides.companyName || 'Test Buyer Co.',
      },
    });

    const buyerRole = await prisma.role.findFirst({ where: { name: 'BUYER' } });
    if (!buyerRole) throw new Error('BUYER role not seeded — run db:seed first');
    await prisma.userRole.create({ data: { userId: user.id, roleId: buyerRole.id } });

    return { user, buyer };
  },

  async createFPO(overrides: Record<string, any> = {}) {
    const tenantId = overrides.tenantId || (await this.createTenant()).id;
    return prisma.fPO.create({
      data: {
        name: overrides.name || 'Test FPO',
        tenantId,
        ...overrides,
      },
    });
  },
};

// JWT Token generation for testing
export const generateToken = (payload: any, expiresIn = '1h') => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn } as any);
};

export const generateAuthHeaders = (user: any) => {
  const token = generateToken({
    userId: user.id,
    tenantId: user.tenantId,
    roles: user.roles?.map((r: any) => r.role?.name || r) || ['FARMER'],
  });
  return {
    Authorization: `Bearer ${token}`,
    'X-Tenant-Id': user.tenantId,
  };
};

// Database cleanup utility — deletes in reverse FK dependency order
export const cleanupTestData = async () => {
  try {
    await prisma.auditLog.deleteMany({});
    await prisma.syncLog.deleteMany({});
    await prisma.document.deleteMany({});
    await prisma.ledger.deleteMany({});
    await prisma.payment.deleteMany({});
    await prisma.invoice.deleteMany({});
    await prisma.goodsReceiptItem.deleteMany({});
    await prisma.goodsReceipt.deleteMany({});
    await prisma.pOItem.deleteMany({});
    await prisma.purchaseOrder.deleteMany({});
    await prisma.quotationItem.deleteMany({});
    await prisma.quotation.deleteMany({});
    await prisma.salesItem.deleteMany({});
    await prisma.salesOrder.deleteMany({});
    await prisma.stockMovement.deleteMany({});
    await prisma.inventory.deleteMany({});
    await prisma.produceListing.deleteMany({});
    await prisma.farmerCrop.deleteMany({});
    await prisma.demandItem.deleteMany({});
    await prisma.demand.deleteMany({});
    await prisma.supplierProduct.deleteMany({});
    await prisma.supplier.deleteMany({});
    await prisma.buyer.deleteMany({});
    await prisma.farmer.deleteMany({});
    await prisma.fPO.deleteMany({});
    await prisma.village.deleteMany({});
    await prisma.crop.deleteMany({});
    await prisma.userRole.deleteMany({});
    await prisma.notification.deleteMany({});
    await prisma.refreshToken.deleteMany({});
    await prisma.deviceSession.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.tenant.deleteMany({});
    // Roles are seeded data — do NOT delete them
  } catch (error) {
    console.error('Cleanup error:', error);
  }
};

// Global test hooks
beforeAll(async () => {
  // Verify DB connection
  await prisma.$connect();
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Isolate each test
  await cleanupTestData();
});
