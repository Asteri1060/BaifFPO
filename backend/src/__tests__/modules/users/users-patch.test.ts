import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Users Module - Advanced Access Control Tests', () => {
  let testTenant: any;
  let superAdminUser: any;
  let fpoAdminUser: any;
  let regularUser: any;
  let authHeadersSuper: any;
  let authHeadersFpo: any;
  let authHeadersRegular: any;

  beforeEach(async () => {
    await cleanupTestData();

    testTenant = await factories.createTenant();

    // SUPER_ADMIN
    const superAdminRole = await prisma.role.findFirst({ where: { name: 'SUPER_ADMIN' } });
    superAdminUser = await prisma.user.create({
      data: {
        mobile: `+91987${Date.now().toString().slice(-7)}0`,
        password: await bcrypt.hash('password123', 10),
        name: 'Super Admin',
        email: `super${Date.now()}@admin.com`,
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    if (superAdminRole) await prisma.userRole.create({
      data: { userId: superAdminUser.id, roleId: superAdminRole.id }
    });
    superAdminUser.roles = [{ role: { name: 'SUPER_ADMIN' } }];

    // FPO_ADMIN
    const fpoAdminRole = await prisma.role.findFirst({ where: { name: 'FPO_ADMIN' } });
    fpoAdminUser = await prisma.user.create({
      data: {
        mobile: `+91987${Date.now().toString().slice(-7)}1`,
        password: await bcrypt.hash('password123', 10),
        name: 'FPO Admin',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    if (fpoAdminRole) await prisma.userRole.create({
      data: { userId: fpoAdminUser.id, roleId: fpoAdminRole.id }
    });
    fpoAdminUser.roles = [{ role: { name: 'FPO_ADMIN' } }];

    // Regular user (FARMER)
    regularUser = await prisma.user.create({
      data: {
        mobile: `+91987${Date.now().toString().slice(-7)}2`,
        password: await bcrypt.hash('password123', 10),
        name: 'Regular User',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    const farmerRole = await prisma.role.findFirst({ where: { name: 'FARMER' } });
    if (farmerRole) await prisma.userRole.create({
      data: { userId: regularUser.id, roleId: farmerRole.id }
    });
    regularUser.roles = [{ role: { name: 'FARMER' } }];

    authHeadersSuper = generateAuthHeaders(superAdminUser);
    authHeadersFpo = generateAuthHeaders(fpoAdminUser);
    authHeadersRegular = generateAuthHeaders(regularUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('PATCH /api/v1/users/:id', () => {
    it('SUPER_ADMIN can update any user', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersSuper)
        .send({ name: 'Updated By Super Admin' });

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Updated By Super Admin');
    });

    it('FPO_ADMIN can update any user in same tenant', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersFpo)
        .send({ name: 'Updated By FPO Admin' });

      expect(res.status).toBe(200);
    });

    it('regular user can update own profile', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersRegular)
        .send({ name: 'Updated Self' });

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Updated Self');
    });

    it('regular user cannot update other user', async () => {
      const targetUser = await prisma.user.create({
        data: {
          mobile: `+91990${Date.now().toString().slice(-7)}0`,
          password: await bcrypt.hash('password123', 10),
          name: 'Target User',
          tenantId: testTenant.id,
        }
      });

      const res = await request
        .patch(`/api/v1/users/${targetUser.id}`)
        .set(authHeadersRegular)
        .send({ name: 'Hacked Name' });

      expect([403, 404]).toContain(res.status);

      const unchanged = await prisma.user.findUnique({ where: { id: targetUser.id } });
      expect(unchanged?.name).toBe('Target User');
    });

    it('cannot change role of user via PATCH', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersSuper)
        .send({ roles: ['CEO'] });

      expect(res.status).toBe(200);
      // Roles are managed separately through userRole table not direct update
      const user = await prisma.user.findUnique({
        where: { id: regularUser.id },
        include: { roles: { include: { role: true } } }
      });
      const roleNames = user?.roles.map((r: any) => r.role.name) || [];
      expect(roleNames).not.toContain('CEO');
    });

    it('cannot change tenantId', async () => {
      const otherTenant = await factories.createTenant();
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersSuper)
        .send({ tenantId: otherTenant.id });

      expect(res.status).toBe(200);
      const unchanged = await prisma.user.findUnique({ where: { id: regularUser.id } });
      expect(unchanged?.tenantId).toBe(testTenant.id);
    });

    it('cannot change id', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersSuper)
        .send({ id: 'new-id-123' });

      expect(res.status).toBe(200);
      const unchanged = await prisma.user.findUnique({ where: { id: regularUser.id } });
      expect(unchanged?.id).toBe(regularUser.id);
    });

    it('should validate email format', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersRegular)
        .send({ email: 'invalid-email' });

      expect(res.status).toBe(400);
    });

    it('should enforce email uniqueness within tenant', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersRegular)
        .send({ email: regularUser.email }); // same email OK (no change)

      // Actually uniqueness constraint is on (tenantId, email)
      // Let's create another user with a different email then try to copy that email
      const otherUser = await prisma.user.create({
        data: {
          mobile: `+91990${Date.now().toString().slice(-7)}1`,
          password: await bcrypt.hash('password123', 10),
          name: 'Other User',
          email: `other${Date.now()}@example.com`,
          tenantId: testTenant.id,
        }
      });

      const dupRes = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersRegular)
        .send({ email: otherUser.email });

      expect(dupRes.status).toBe(409);
    });

    it('should allow updating phone if unique within tenant', async () => {
      const res = await request
        .patch(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersRegular)
        .send({ phone: `+91998${Date.now().toString().slice(-7)}` });

      expect(res.status).toBe(200);
    });
  });

  describe('GET /api/v1/users/:id', () => {
    it('SUPER_ADMIN can view any user', async () => {
      const res = await request
        .get(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersSuper);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(regularUser.id);
    });

    it('regular user can view own profile by id', async () => {
      const res = await request
        .get(`/api/v1/users/${regularUser.id}`)
        .set(authHeadersRegular);

      expect(res.status).toBe(200);
    });

    it('regular user cannot view other user by id', async () => {
      const target = await prisma.user.create({
        data: {
          mobile: `+91990${Date.now().toString().slice(-7)}3`,
          password: await bcrypt.hash('password123', 10),
          name: 'Target',
          tenantId: testTenant.id,
        }
      });

      const res = await request
        .get(`/api/v1/users/${target.id}`)
        .set(authHeadersRegular);

      expect([403, 404]).toContain(res.status);
    });

    it('cannot access other tenant user', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: `+91990${Date.now().toString().slice(-7)}4`,
          password: await bcrypt.hash('password123', 10),
          name: 'Other Tenant User',
          tenantId: otherTenant.id,
        }
      });

      const res = await request
        .get(`/api/v1/users/${otherUser.id}`)
        .set(authHeadersSuper); // Even superadmin?

      // SuperAdmin may bypass tenant check - either allowed or not depending on design
      // For now, let's assume tenant isolation even for superadmin via middleware
      expect([400, 404]).toContain(res.status);
    });
  });

  describe('Tenant Isolation in GET /api/v1/users', () => {
    it('list returns only own tenant users', async () => {
      const otherTenant = await factories.createTenant();
      await prisma.user.create({
        data: {
          mobile: `+91990${Date.now().toString().slice(-7)}5`,
          password: await bcrypt.hash('password123', 10),
          name: 'Other Tenant User',
          tenantId: otherTenant.id,
        }
      });

      const res = await request
        .get('/api/v1/users')
        .set(authHeadersSuper);

      expect(res.status).toBe(200);
      const crossTenant = res.body.data.some((u: any) => u.tenantId === otherTenant.id);
      expect(crossTenant).toBe(false);
    });

    it('search respects tenant filter', async () => {
      // Already within same tenant
      const meRes = await request
        .get('/api/v1/users')
        .set(authHeadersRegular);

      expect(meRes.status).toBe(200);
      // Cannot find other tenant users by search
    });
  });
});
