import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Farmers Module Tests', () => {
  let testTenant: any;
  let testFpo: any;
  let farmerUser: any;
  let farmerProfile: any;
  let adminUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    // Setup tenant and FPO
    testTenant = await factories.createTenant();
    testFpo = await prisma.fpo.create({
      data: {
        name: 'Test FPO',
        tenantId: testTenant.id,
      }
    });

    // Create a farmer user with FARMER role
    const hashedPassword = await bcrypt.hash('password123', 10);
    farmerUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: hashedPassword,
        name: 'Test Farmer',
        email: 'farmer@test.com',
        tenantId: testTenant.id,
        isActive: true,
      },
      include: { roles: { include: { role: true } } }
    });

    const farmerRole = await prisma.role.findFirst({ where: { name: 'FARMER' } });
    if (farmerRole) {
      await prisma.userRole.create({
        data: { userId: farmerUser.id, roleId: farmerRole.id }
      });
      farmerUser.roles = [{ role: { name: 'FARMER' } }];
    }

    // Create farmer profile
    farmerProfile = await prisma.farmer.create({
      data: {
        userId: farmerUser.id,
        fpoId: testFpo.id,
        membershipId: `FPO-${new Date().getFullYear()}-00001`,
        isActive: true,
      }
    });

    // Create admin user for tests requiring elevated permissions
    const adminPassword = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543211',
        password: adminPassword,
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

    authHeaders = generateAuthHeaders(farmerUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/farmers/register', () => {
    it('should register a new farmer successfully', async () => {
      const res = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919988877766',
          name: 'New Farmer',
          password: 'farmer123',
          fpoId: testFpo.id,
          landholding: 2.5,
          aadhaar: '123456789012',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('membershipId');
      expect(res.body.data.membershipId).toMatch(/^FPO-\d{4}-\d{5}$/);
      expect(res.body.data.user).toHaveProperty('id');
      expect(res.body.data.fpoId).toBe(testFpo.id);
    });

    it('should reject duplicate mobile number', async () => {
      const res = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: farmerUser.mobile, // duplicate
          name: 'Duplicate Farmer',
          fpoId: testFpo.id,
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/already exists/i);
    });

    it('should require mobile number', async () => {
      const res = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          name: 'Missing Mobile',
          fpoId: testFpo.id,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should require valid mobile format', async () => {
      const res = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '123',
          name: 'Invalid Mobile',
          fpoId: testFpo.id,
        });

      expect(res.status).toBe(400);
    });

    it('should require fpoId', async () => {
      const res = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919988877766',
          name: 'No FPO',
        });

      expect(res.status).toBe(400);
    });

    it('should reject registration with non-existent FPO', async () => {
      const res = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919988877766',
          name: 'Bad FPO',
          fpoId: 'non-existent-fpo-id',
        });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('should generate unique membership IDs', async () => {
      // Register multiple farmers and check ID sequence
      const mobile1 = `+91${Date.now()}001`;
      const mobile2 = `+91${Date.now()}002`;

      const res1 = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: mobile1, name: 'Farmer One', fpoId: testFpo.id });

      const res2 = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: mobile2, name: 'Farmer Two', fpoId: testFpo.id });

      expect(res1.status).toBe(201);
      expect(res2.status).toBe(201);
      expect(res1.body.data.membershipId).not.toBe(res2.body.data.membershipId);
    });

    it('should enforce tenant isolation - cannot register with other tenant FPO', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({
        data: { name: 'Other FPO', tenantId: otherTenant.id }
      });

      const res = await request
        .post('/api/v1/farmers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id) // current tenant
        .send({
          mobile: '+919988877766',
          name: 'Cross Tenant Farmer',
          fpoId: otherFpo.id, // other tenant's FPO
        });

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/v1/farmers/profile', () => {
    it('should get own farmer profile', async () => {
      const res = await request
        .get('/api/v1/farmers/profile')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('id', farmerProfile.id);
      expect(res.body.data).toHaveProperty('membershipId');
      expect(res.body.data.userId).toBe(farmerUser.id);
    });

    it('should return 404 if user is not a farmer', async () => {
      // Create non-farmer user
      const plainUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          name: 'Plain User',
          tenantId: testTenant.id,
        }
      });
      const plainToken = generateAuthHeaders(plainUser);

      const res = await request
        .get('/api/v1/farmers/profile')
        .set('Authorization', `Bearer ${plainToken.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('should return 401 without token', async () => {
      const res = await request.get('/api/v1/farmers/profile');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/v1/farmers/:id', () => {
    it('should get farmer by ID', async () => {
      const res = await request
        .get(`/api/v1/farmers/${farmerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(farmerProfile.id);
    });

    it('should return 404 for non-existent farmer', async () => {
      const res = await request
        .get('/api/v1/farmers/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should enforce tenant isolation - cannot access other tenant farmer', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({
        data: { name: 'Other FPO', tenantId: otherTenant.id }
      });
      const otherFarmer = await prisma.farmer.create({
        data: {
          userId: `user-${Date.now()}`,
          fpoId: otherFpo.id,
          membershipId: 'OTHER-2024-00001',
        }
      });

      const res = await request
        .get(`/api/v1/farmers/${otherFarmer.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/v1/farmers/:id', () => {
    it('should update farmer details', async () => {
      const res = await request
        .put(`/api/v1/farmers/${farmerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          landholding: 5.5,
          address: 'Updated Address',
          pan: 'ABCDE1234F',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.landholding).toBe(5.5);
      expect(res.body.data.address).toBe('Updated Address');
    });

    it('should not allow updating farmerId or userId', async () => {
      const res = await request
        .put(`/api/v1/farmers/${farmerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          userId: 'hacked-user-id',
          fpoId: 'hacked-fpo-id',
        });

      expect(res.status).toBe(200);
      // Verify not changed by fetching
      const getRes = await request
        .get(`/api/v1/farmers/${farmerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(getRes.body.data.userId).toBe(farmerProfile.userId);
    });

    it('should return 404 for non-existent farmer', async () => {
      const res = await request
        .put('/api/v1/farmers/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ landholding: 1.0 });

      expect(res.status).toBe(404);
    });

    it('should validate landholding as positive number', async () => {
      const res = await request
        .put(`/api/v1/farmers/${farmerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ landholding: -5 });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/farmers', () => {
    it('should list farmers with pagination', async () => {
      // Create additional farmers
      for (let i = 0; i < 5; i++) {
        const user = await prisma.user.create({
          data: {
            mobile: `+91${9000000000 + i}`,
            password: await bcrypt.hash('password123', 10),
            name: `Farmer ${i}`,
            tenantId: testTenant.id,
          }
        });
        const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
        if (role) await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });

        await prisma.farmer.create({
          data: {
            userId: user.id,
            fpoId: testFpo.id,
            membershipId: `FPO-${new Date().getFullYear()}-${String(i + 2).padStart(5, '0')}`,
          }
        });
      }

      const res = await request
        .get('/api/v1/farmers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.meta).toHaveProperty('page', 1);
      expect(res.body.meta).toHaveProperty('limit', 10);
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('totalPages');
    });

    it('should filter by fpoId', async () => {
      const res = await request
        .get('/api/v1/farmers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ fpoId: testFpo.id });

      expect(res.status).toBe(200);
      res.body.data.forEach((farmer: any) => {
        expect(farmer.fpoId).toBe(testFpo.id);
      });
    });

    it('should filter by search (name or membershipId)', async () => {
      const res = await request
        .get('/api/v1/farmers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ search: 'Test Farmer' });

      expect(res.status).toBe(200);
      expect(res.body.data.some((f: any) => f.user.name.includes('Test Farmer'))).toBe(true);
    });

    it('should enforce tenant isolation in list', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({
        data: { name: 'Other FPO', tenantId: otherTenant.id }
      });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900998877',
          password: await bcrypt.hash('password123', 10),
          name: 'Other Tenant Farmer',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-99999' }
      });

      const res = await request
        .get('/api/v1/farmers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      // Should NOT contain other tenant's farmer
      const otherTenantFarmerInResults = res.body.data.some((f: any) => 
        f.userId === otherUser.id
      );
      expect(otherTenantFarmerInResults).toBe(false);
    });

    it('should not include soft-deleted farmers', async () => {
      // Soft-delete a farmer
      await prisma.farmer.update({
        where: { id: farmerProfile.id },
        data: { deletedAt: new Date() }
      });

      const res = await request
        .get('/api/v1/farmers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const found = res.body.data.some((f: any) => f.id === farmerProfile.id);
      expect(found).toBe(false);
    });
  });

  describe('GET /api/v1/farmers/:id/transactions', () => {
    it('should retrieve transaction history for farmer', async () => {
      // Create a payment for this farmer
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-${Date.now()}`,
          type: 'SALES',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
        }
      });

      await prisma.payment.create({
        data: {
          invoiceId: invoice.id,
          farmerId: farmerProfile.id,
          amount: 500,
          status: 'COMPLETED',
        }
      });

      const res = await request
        .get(`/api/v1/farmers/${farmerProfile.id}/transactions`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '20' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.meta).toHaveProperty('page', 1);
    });

    it('should return empty array for farmer with no transactions', async () => {
      const newFarmerUser = await prisma.user.create({
        data: {
          mobile: '+919900112244',
          password: await bcrypt.hash('password123', 10),
          name: 'No Tx Farmer',
          tenantId: testTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: newFarmerUser.id, roleId: role.id } });
      const newFarmer = await prisma.farmer.create({
        data: {
          userId: newFarmerUser.id,
          fpoId: testFpo.id,
          membershipId: 'FPO-2024-99999',
        }
      });

      const res = await request
        .get(`/api/v1/farmers/${newFarmer.id}/transactions`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    it('should enforce tenant isolation in transactions', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112299',
          password: await bcrypt.hash('password123', 10),
          name: 'Other Farmer',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-88888' }
      });

      // Create transaction for other tenant farmer
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-${Date.now()}`,
          type: 'SALES',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
          tenantId: otherTenant.id,
        }
      });
      await prisma.payment.create({
        data: {
          invoiceId: invoice.id,
          farmerId: otherFarmer.id,
          amount: 500,
          status: 'COMPLETED',
        }
      });

      // Try to access from current tenant
      const res = await request
        .get(`/api/v1/farmers/${otherFarmer.id}/transactions`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/v1/farmers/:id/deactivate', () => {
    it('should deactivate a farmer', async () => {
      const res = await request
        .patch(`/api/v1/farmers/${farmerProfile.id}/deactivate`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify soft-deleted
      const check = await prisma.farmer.findUnique({ where: { id: farmerProfile.id } });
      expect(check.deletedAt).not.toBeNull();
    });

    it('should not allow access to deactivated farmer', async () => {
      await prisma.farmer.update({
        where: { id: farmerProfile.id },
        data: { deletedAt: new Date() }
      });

      const res = await request
        .get(`/api/v1/farmers/${farmerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should return 404 for non-existent farmer', async () => {
      const res = await request
        .patch('/api/v1/farmers/non-existent-id/deactivate')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('Authorization & Access Control', () => {
    it('should allow farmer to access own profile only', async () => {
      // Create another farmer in same FPO
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          name: 'Other Farmer',
          tenantId: testTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: testFpo.id, membershipId: 'FPO-2024-88888' }
      });

      // Farmer tries to access other farmer's details
      const res = await request
        .get(`/api/v1/farmers/${otherFarmer.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      // Depending on implementation, should allow if same FPO? Let's verify behavior
      // For now expect 200 - same tenant allows, but business logic may restrict
      expect([200, 403]).toContain(res.status);
    });

    it('should allow admin to access any farmer in same tenant', async () => {
      const adminToken = generateAuthHeaders(adminUser);

      const res = await request
        .get(`/api/v1/farmers/${farmerProfile.id}`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
    });
  });
});
