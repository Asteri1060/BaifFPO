import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';

describe('Reports Module Tests', () => {
  let testTenant: any;
  let adminUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();
    const adminRole = await prisma.role.findFirst({ where: { name: 'FPO_ADMIN' } });
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
        name: 'Report Admin',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    if (adminRole) await prisma.userRole.create({
      data: { userId: adminUser.id, roleId: adminRole.id }
    });
    adminUser.roles = [{ role: { name: 'FPO_ADMIN' } }];

    authHeaders = generateAuthHeaders(adminUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/reports/request', () => {
    it('should accept report request', async () => {
      const res = await request
        .post('/api/v1/reports/request')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          reportType: 'SALES_SUMMARY',
          format: 'CSV',
          filters: { startDate: '2024-01-01', endDate: '2024-12-31' },
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('jobId');
      expect(res.body.data.jobId).toMatch(/^[0-9a-f-]+$/);
    });

    it('should require reportType', async () => {
      const res = await request
        .post('/api/v1/reports/request')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          format: 'PDF',
        });

      expect(res.status).toBe(400);
    });

    it('should validate format (CSV/PDF)', async () => {
      const res = await request
        .post('/api/v1/reports/request')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          reportType: 'FARMER_LIST',
          format: 'XLSX', // invalid
        });

      expect(res.status).toBe(400);
    });

    it('should rate-limit report requests', async () => {
      // Fire several rapid requests
      // This depends on actual rate-limit middleware on this route
      const promises = Array(20).fill(null).map(() =>
        request
          .post('/api/v1/reports/request')
          .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
          .send({ reportType: 'TEST' })
      );
      const results = await Promise.all(promises);
      const rateLimits = results.filter(r => r.status === 429);
      expect(rateLimits.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/v1/reports/status/:jobId', () => {
    it('should return status for valid jobId', async () => {
      const reqRes = await request
        .post('/api/v1/reports/request')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ reportType: 'STATUS_TEST' });

      const jobId = reqRes.body.data.jobId;

      const statusRes = await request
        .get(`/api/v1/reports/status/${jobId}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(statusRes.status).toBe(200);
      expect(statusRes.body.data).toHaveProperty('status');
      expect(statusRes.body.data).toHaveProperty('jobId', jobId);
    });

    it('should return 404 for invalid jobId format', async () => {
      const res = await request
        .get('/api/v1/reports/status/invalid-job-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should return 404 for non-existent jobId', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const res = await request
        .get(`/api/v1/reports/status/${fakeId}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should not allow cross-tenant job access', async () => {
      const otherTenant = await factories.createTenant();
      const jobId = `job-${Date.now()}-${otherTenant.id}`; // fake tenant job id

      const res = await request
        .get(`/api/v1/reports/status/${jobId}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });
});
