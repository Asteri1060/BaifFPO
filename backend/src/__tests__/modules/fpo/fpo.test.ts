import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('FPO Module Tests', () => {
  let testTenant: any;
  let adminUser: any;
  let authHeaders: any;
  let testFpo: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();

    // Create admin user
    const hashedPassword = await bcrypt.hash('password123', 10);
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: hashedPassword,
        name: 'Admin User',
        email: 'admin@test.com',
        tenantId: testTenant.id,
        isActive: true,
      },
      include: { roles: { include: { role: true } } }
    });

    const adminRole = await prisma.role.findFirst({ where: { name: 'FPO_ADMIN' } });
    if (adminRole) {
      await prisma.userRole.create({
        data: { userId: adminUser.id, roleId: adminRole.id }
      });
      adminUser.roles = [{ role: { name: 'FPO_ADMIN' } }];
    }

    authHeaders = generateAuthHeaders(adminUser);

    // Create a test FPO
    testFpo = await prisma.fpo.create({
      data: {
        name: 'Existing FPO',
        tenantId: testTenant.id,
        address: '123 Test Street',
        district: 'Test District',
        state: 'Test State',
      }
    });
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/fpo', () => {
    it('should create a new FPO', async () => {
      const res = await request
        .post('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          name: 'New Test FPO',
          hindiName: 'नया टेस्ट एफपीओ',
          registrationNumber: 'REG123456',
          address: '456 Test Avenue',
          district: 'Test District',
          state: 'Test State',
          taxId: 'TAX123456',
          bankDetails: {
            bankName: 'Test Bank',
            accountNumber: '1234567890',
            ifsc: 'TEST0001234',
          },
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.name).toBe('New Test FPO');
      expect(res.body.data.hindiName).toBe('नया टेस्ट एफपीओ');
      expect(res.body.data.tenantId).toBe(testTenant.id);
    });

    it('should create FPO without optional fields', async () => {
      const res = await request
        .post('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          name: 'Minimal FPO',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe('Minimal FPO');
      expect(res.body.data.hindiName).toBeNull();
      expect(res.body.data.bankDetails).toBeNull();
    });

    it('should require name field', async () => {
      const res = await request
        .post('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          address: 'Address only',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should enforce tenant isolation - cannot create FPO for other tenant', async () => {
      const otherTenant = await factories.createTenant({ subdomain: 'other-tenant' });

      const res = await request
        .post('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', otherTenant.id)
        .send({
          name: 'Other Tenant FPO',
        });

      // Since we're admin of testTenant, can't create in otherTenant
      expect([400, 403, 404]).toContain(res.status);
    });

    it('should allow duplicate registration numbers across tenants', async () => {
      const otherTenant = await factories.createTenant();
      await prisma.fpo.create({
        data: {
          name: 'Other FPO with same reg',
          registrationNumber: 'DUPLICATE123',
          tenantId: otherTenant.id,
        }
      });

      const res = await request
        .post('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          name: 'New FPO with same reg',
          registrationNumber: 'DUPLICATE123',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.registrationNumber).toBe('DUPLICATE123');
    });

    it('should reject duplicate registration number within same tenant if enforced', async () => {
      const res = await request
        .post('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          name: 'Duplicate Reg FPO',
          registrationNumber: testFpo.registrationNumber || 'REG123456',
        });

      // If unique constraint on registrationNumber in DB, should fail with 400/409
      // Depends on whether registrationNumber has unique constraint globally
      // Schema shows: registrationNumber String? @unique
      // This is a GLOBAL unique constraint - so duplicate should fail
      expect([400, 409]).toContain(res.status);
    });
  });

  describe('GET /api/v1/fpo', () => {
    it('should list FPOs with pagination', async () => {
      // Create multiple FPOs
      for (let i = 0; i < 3; i++) {
        await prisma.fpo.create({
          data: {
            name: `List FPO ${i}`,
            tenantId: testTenant.id,
          }
        });
      }

      const res = await request
        .get('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should filter by tenant - should only return own tenant FPOs', async () => {
      const otherTenant = await factories.createTenant();
      await prisma.fpo.create({
        data: { name: 'Other Tenant FPO', tenantId: otherTenant.id }
      });

      const res = await request
        .get('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const otherTenantFound = res.body.data.some((f: any) => f.tenantId === otherTenant.id);
      expect(otherTenantFound).toBe(false);
    });

    it('should support search by name', async () => {
      const res = await request
        .get('/api/v1/fpo')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ search: 'Existing' });

      expect(res.status).toBe(200);
      expect(res.body.data.some((f: any) => f.name.includes('Existing'))).toBe(true);
    });
  });

  describe('GET /api/v1/fpo/:id', () => {
    it('should get FPO by ID', async () => {
      const res = await request
        .get(`/api/v1/fpo/${testFpo.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(testFpo.id);
      expect(res.body.data).toHaveProperty('name');
      expect(res.body.data).toHaveProperty('tenantId');
    });

    it('should return 404 for non-existent FPO', async () => {
      const res = await request
        .get('/api/v1/fpo/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({
        data: { name: 'Other FPO', tenantId: otherTenant.id }
      });

      const res = await request
        .get(`/api/v1/fpo/${otherFpo.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/v1/fpo/:id', () => {
    it('should update FPO details', async () => {
      const res = await request
        .put(`/api/v1/fpo/${testFpo.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          name: 'Updated FPO Name',
          hindiName: 'अद्यतन एफपीओ',
          address: 'New Address',
          taxId: 'NEWTAX123',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Updated FPO Name');
      expect(res.body.data.hindiName).toBe('अद्यतन एफपीओ');
    });

    it('should not allow updating tenantId', async () => {
      const otherTenant = await factories.createTenant();
      const res = await request
        .put(`/api/v1/fpo/${testFpo.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          tenantId: otherTenant.id,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.tenantId).toBe(testTenant.id);
    });

    it('should not allow updating id', async () => {
      const res = await request
        .put(`/api/v1/fpo/${testFpo.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          id: 'new-id-attempt',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(testFpo.id);
    });

    it('should return 404 for non-existent FPO', async () => {
      const res = await request
        .put('/api/v1/fpo/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ name: 'Update Attempt' });

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/v1/fpo/:id/farmers', () => {
    it('should return farmers belonging to the FPO', async () => {
      const res = await request
        .get(`/api/v1/fpo/${testFpo.id}/farmers`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '20' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      // Should include farmerProfile
      expect(res.body.data.some((f: any) => f.id === farmerProfile.id)).toBe(true);
    });

    it('should respect tenant isolation - not return other tenant farmers', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({
        data: { name: 'Other FPO', tenantId: otherTenant.id }
      });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          name: 'Other Farmer',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });

      const res = await request
        .get(`/api/v1/fpo/${testFpo.id}/farmers`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const otherTenantFarmerInResults = res.body.data.some((f: any) => 
        f.userId === otherUser.id
      );
      expect(otherTenantFarmerInResults).toBe(false);
    });

    it('should include pagination metadata', async () => {
      const res = await request
        .get(`/api/v1/fpo/${testFpo.id}/farmers`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '5' });

      expect(res.body.meta).toHaveProperty('page', 1);
      expect(res.body.meta).toHaveProperty('limit', 5);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should return 404 for non-existent FPO', async () => {
      const res = await request
        .get('/api/v1/fpo/non-existent-id/farmers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should not include soft-deleted farmers', async () => {
      await prisma.farmer.update({
        where: { id: farmerProfile.id },
        data: { deletedAt: new Date() }
      });

      const res = await request
        .get(`/api/v1/fpo/${testFpo.id}/farmers`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const found = res.body.data.some((f: any) => f.id === farmerProfile.id);
      expect(found).toBe(false);
    });
  });

  describe('GET /api/v1/fpo/:id/stats', () => {
    it('should return FPO statistics', async () => {
      // Create some related data for stats
      await prisma.inventory.create({
        data: {
          fpoId: testFpo.id,
          itemName: 'Test Inventory',
          quantity: 100,
          unitPrice: 50,
        }
      });

      const res = await request
        .get(`/api/v1/fpo/${testFpo.id}/stats`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('totalFarmers');
      expect(res.body.data).toHaveProperty('totalInventory');
      expect(res.body.data).toHaveProperty('totalDemands');
      expect(res.body.data).toHaveProperty('totalPurchases');
      expect(res.body.data).toHaveProperty('totalSales');
      expect(res.body.data).toHaveProperty('pendingOrders');
    });

    it('should calculate stats only for own tenant', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({
        data: { name: 'Other FPO', tenantId: otherTenant.id }
      });
      await prisma.farmer.create({
        data: {
          userId: `user-${Date.now()}`,
          fpoId: otherFpo.id,
          membershipId: 'OTHER-2024-00001',
        }
      });

      const res = await request
        .get(`/api/v1/fpo/${testFpo.id}/stats`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      // Should NOT include other tenant's farmers
      expect(res.body.data.totalFarmers).toBeLessThanOrEqual(1); // only our test farmer
    });

    it('should return 404 for non-existent FPO', async () => {
      const res = await request
        .get('/api/v1/fpo/non-existent-id/stats')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('Tenant Isolation Security', () => {
    it('should not allow cross-tenant FPO access', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({
        data: { name: 'Other FPO', tenantId: otherTenant.id }
      });

      // GET
      const getRes = await request
        .get(`/api/v1/fpo/${otherFpo.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);
      expect(getRes.status).toBe(404);

      // PUT
      const putRes = await request
        .put(`/api/v1/fpo/${otherFpo.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ name: 'Hacked' });
      expect(putRes.status).toBe(404);

      // Farmers
      const farmersRes = await request
        .get(`/api/v1/fpo/${otherFpo.id}/farmers`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);
      expect(farmersRes.status).toBe(404);

      // Stats
      const statsRes = await request
        .get(`/api/v1/fpo/${otherFpo.id}/stats`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);
      expect(statsRes.status).toBe(404);
    });
  });

  describe('Authorization Requirements', () => {
    it('should require authentication for all endpoints', async () => {
      const endpoints = [
        ['POST', '/api/v1/fpo'],
        ['GET', '/api/v1/fpo'],
        ['GET', `/api/v1/fpo/${testFpo.id}`],
        ['PUT', `/api/v1/fpo/${testFpo.id}`],
        ['GET', `/api/v1/fpo/${testFpo.id}/farmers`],
        ['GET', `/api/v1/fpo/${testFpo.id}/stats`],
      ];

      for (const [method, endpoint] of endpoints) {
        let res;
        if (method === 'POST') {
          res = await request.post(endpoint).send({ name: 'Test' });
        } else if (method === 'PUT') {
          res = await request.put(endpoint).send({ name: 'Test' });
        } else {
          res = await request.get(endpoint);
        }
        expect(res.status).toBe(401);
      }
    });
  });
});
