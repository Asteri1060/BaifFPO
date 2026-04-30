import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Audit Module Tests', () => {
  let testTenant: any;
  let superAdminUser: any;
  let ceoUser: any;
  let fpoAdminUser: any;
  let authHeadersSuper: any;
  let authHeadersCeo: any;
  let authHeadersFpo: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();

    // SUPER_ADMIN
    const superAdminRole = await prisma.role.findFirst({ where: { name: 'SUPER_ADMIN' } });
    superAdminUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: await bcrypt.hash('password123', 10),
        name: 'Super Admin',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    if (superAdminRole) {
      await prisma.userRole.create({
        data: { userId: superAdminUser.id, roleId: superAdminRole.id }
      });
      superAdminUser.roles = [{ role: { name: 'SUPER_ADMIN' } }];
    }

    // CEO
    const ceoRole = await prisma.role.findFirst({ where: { name: 'CEO' } });
    ceoUser = await prisma.user.create({
      data: {
        mobile: '+919876543211',
        password: await bcrypt.hash('password123', 10),
        name: 'CEO User',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    if (ceoRole) {
      await prisma.userRole.create({
        data: { userId: ceoUser.id, roleId: ceoRole.id }
      });
      ceoUser.roles = [{ role: { name: 'CEO' } }];
    }

    // FPO_ADMIN (should not have access)
    const fpoAdminRole = await prisma.role.findFirst({ where: { name: 'FPO_ADMIN' } });
    fpoAdminUser = await prisma.user.create({
      data: {
        mobile: '+919876543212',
        password: await bcrypt.hash('password123', 10),
        name: 'FPO Admin',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    if (fpoAdminRole) {
      await prisma.userRole.create({
        data: { userId: fpoAdminUser.id, roleId: fpoAdminRole.id }
      });
      fpoAdminUser.roles = [{ role: { name: 'FPO_ADMIN' } }];
    }

    authHeadersSuper = generateAuthHeaders(superAdminUser);
    authHeadersCeo = generateAuthHeaders(ceoUser);
    authHeadersFpo = generateAuthHeaders(fpoAdminUser);

    // Generate some audit logs
    await prisma.farmer.create({
      data: {
        userId: `user-audit-${Date.now()}`,
        fpoId: `fpo-audit-${Date.now()}`,
        membershipId: 'AUDIT-001',
      },
      // Skip audit by running directly via prisma
    });
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('GET /api/audit', () => {
    it('should allow SUPER_ADMIN to access audit logs', async () => {
      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
    });

    it('should allow CEO to access audit logs', async () => {
      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersCeo.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
    });

    it('should deny access to FPO_ADMIN', async () => {
      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersFpo.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(403);
    });

    it('should require authentication', async () => {
      const res = await request.get('/api/audit');
      expect(res.status).toBe(401);
    });

    it('should enforce tenant filter - only own tenant logs', async () => {
      // Create logs for other tenant
      const otherTenant = await factories.createTenant();
      await prisma.auditLog.create({
        data: {
          userId: 'other-user',
          tenantId: otherTenant.id,
          action: 'TEST',
          entity: 'User',
          entityId: 'user-id',
        }
      });

      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const crossTenant = res.body.data.some((log: any) => log.tenantId === otherTenant.id);
      expect(crossTenant).toBe(false);
    });

    it('should support pagination', async () => {
      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.meta).toHaveProperty('page', 1);
      expect(res.body.meta).toHaveProperty('limit', 10);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should support filtering by action and entity', async () => {
      // Create specific audit log
      await prisma.auditLog.create({
        data: {
          userId: superAdminUser.id,
          tenantId: testTenant.id,
          action: 'CREATE_FARMER',
          entity: 'Farmer',
          entityId: 'farmer-123',
        }
      });

      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`)
        .query({ action: 'CREATE_FARMER' });

      expect(res.status).toBe(200);
      const filtered = res.body.data.every((log: any) => log.action === 'CREATE_FARMER');
      expect(filtered).toBe(true);
    });

    it('should support date range filters', async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      await prisma.auditLog.create({
        data: {
          userId: superAdminUser.id,
          tenantId: testTenant.id,
          action: 'YESTERDAY_ACTION',
          entity: 'Test',
          entityId: 'test-1',
        }
      });

      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`)
        .query({
          startDate: yesterday.toISOString().split('T')[0],
          endDate: new Date().toISOString().split('T')[0],
        });

      expect(res.status).toBe(200);
    });

    it('should order by timestamp descending', async () => {
      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      if (res.body.data.length > 1) {
        const t1 = new Date(res.body.data[0].timestamp).getTime();
        const t2 = new Date(res.body.data[1].timestamp).getTime();
        expect(t1).toBeGreaterThanOrEqual(t2);
      }
    });

    it('should not expose other tenant UUIDs in logs', async () => {
      // Already tested via tenant isolation
      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      res.body.data.forEach((log: any) => {
        expect(log.tenantId).toBe(testTenant.id);
      });
    });

    it('should limit result set to prevent memory exhaustion', async () => {
      // No limit param enforced - should still default to safe page size
      const res = await request
        .get('/api/audit')
        .set('Authorization', `Bearer ${authHeadersSuper.Authorization.split(' ')[1]}`)
        .query({ limit: '100' }); // Max allowed

      expect(res.body.data.length).toBeLessThanOrEqual(100);
    });
  });
});
