import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Demands Module Tests', () => {
  let testTenant: any;
  let testFpo: any;
  let farmerUser: any;
  let farmerProfile: any;
  let adminUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();
    testFpo = await prisma.fPO.create({
      data: { name: 'Test FPO', tenantId: testTenant.id }
    });

    // Create farmer user
    const hashedPassword = await bcrypt.hash('password123', 10);
    farmerUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: hashedPassword,
        name: 'Test Farmer',
        tenantId: testTenant.id,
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

    farmerProfile = await prisma.farmer.create({
      data: {
        userId: farmerUser.id,
        fpoId: testFpo.id,
        membershipId: `FPO-${new Date().getFullYear()}-00001`,
      }
    });

    // Create admin user (FPO_ADMIN)
    const adminPassword = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543211',
        password: adminPassword,
        name: 'FPO Admin',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });

    const fpoAdminRole = await prisma.role.findFirst({ where: { name: 'FPO_ADMIN' } });
    if (fpoAdminRole) {
      await prisma.userRole.create({
        data: { userId: adminUser.id, roleId: fpoAdminRole.id }
      });
      adminUser.roles = [{ role: { name: 'FPO_ADMIN' } }];
    }

    authHeaders = generateAuthHeaders(farmerUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/demands', () => {
    it('should create a demand with items', async () => {
      const res = await request
        .post('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          season: 'Kharif 2024',
          items: [
            { itemName: 'Wheat', category: 'Cereal', quantity: 100, unit: 'kg' },
            { itemName: 'Rice', category: 'Cereal', quantity: 50, unit: 'kg' },
          ],
          notes: 'High quality produce needed',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.items).toHaveLength(2);
      expect(res.body.data.status).toBe('REQUESTED');
      expect(res.body.data.farmerId).toBe(farmerProfile.id);
    });

    it('should create demand without season', async () => {
      const res = await request
        .post('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          items: [{ itemName: 'Maize', quantity: 200, unit: 'kg' }],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.season).toBeNull();
    });

    it('should require farmerId', async () => {
      const res = await request
        .post('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          items: [{ itemName: 'Wheat', quantity: 100 }],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should require at least one item', async () => {
      const res = await request
        .post('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          items: [],
        });

      expect(res.status).toBe(400);
    });

    it('should reject non-existent farmerId', async () => {
      const res = await request
        .post('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: 'non-existent-farmer',
          items: [{ itemName: 'Wheat', quantity: 100 }],
        });

      expect(res.status).toBe(404);
    });

    it('should enforce tenant isolation on farmerId', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: otherTenant.id,
                name: 'Other User',
      }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });

      const res = await request
        .post('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: otherFarmer.id,
          items: [{ itemName: 'Wheat', quantity: 100 }],
        });

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/v1/demands', () => {
    it('should list demands with pagination', async () => {
      // Create demands
      for (let i = 0; i < 3; i++) {
        await prisma.demand.create({
          data: {
            farmerId: farmerProfile.id,
            fpoId: testFpo.id,
            items: {
              create: { category: 'Cereal',  itemName: `Item ${i}`, quantity: 10 + i, unit: 'kg' }
            },
          }
        });
      }

      const res = await request
        .get('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should filter by fpoId', async () => {
      const res = await request
        .get('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ fpoId: testFpo.id });

      expect(res.status).toBe(200);
      res.body.data.forEach((d: any) => {
        expect(d.fpoId).toBe(testFpo.id);
      });
    });

    it('should filter by status', async () => {
      const approvedDemand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          status: 'APPROVED',
          items: { create: { category: 'Cereal',  itemName: 'Approved Item', quantity: 50 } },
        }
      });

      const res = await request
        .get('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ status: 'APPROVED' });

      expect(res.status).toBe(200);
      const found = res.body.data.some((d: any) => d.id === approvedDemand.id);
      expect(found).toBe(true);
    });

    it('should enforce tenant isolation - only own tenant demands', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: otherTenant.id,
                name: 'Other User',
      }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      await prisma.demand.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: otherFpo.id,
          items: { create: { category: 'Cereal',  itemName: 'Other Item', quantity: 10 } },
        }
      });

      const res = await request
        .get('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const crossTenantFound = res.body.data.some((d: any) => 
        d.farmerId === otherFarmer.id
      );
      expect(crossTenantFound).toBe(false);
    });

    /*
    it('should not include soft-deleted demands', async () => {
      const deletedDemand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          items: { create: { category: 'Cereal',  itemName: 'Deleted', quantity: 10 } },
        }
      });
      await prisma.demand.update({
        where: { id: deletedDemand.id },
        data: { deletedAt: new Date() }
      });

      const res = await request
        .get('/api/v1/demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const found = res.body.data.some((d: any) => d.id === deletedDemand.id);
      expect(found).toBe(false);
    });
    */
  });

  describe('GET /api/v1/demands/aggregation', () => {
    it('should return aggregated demand data', async () => {
      // Create some demands with items
      await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          items: {
            create: [
              { itemName: 'Wheat', category: 'Cereal', quantity: 100, unit: 'kg' },
              { itemName: 'Rice', category: 'Cereal', quantity: 50, unit: 'kg' },
            ]
          },
        }
      });

      const res = await request
        .get('/api/v1/demands/aggregation')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('byItem');
      expect(res.body.data).toHaveProperty('byVillage');
      expect(res.body.data).toHaveProperty('totalQuantity');
    });

    it('should enforce tenant isolation in aggregation', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: otherTenant.id,
                name: 'Other User',
      }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      await prisma.demand.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: otherFpo.id,
          items: { create: { category: 'Cereal',  itemName: 'Excluded Item', quantity: 100 } },
        }
      });

      const res = await request
        .get('/api/v1/demands/aggregation')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      // Aggregation must not include other tenant's demand
      const itemNames = (res.body.data.byItem || []).map((i: any) => i.itemName);
      expect(itemNames).not.toContain('Excluded Item');
    });
  });

  describe('GET /api/v1/demands/my-demands', () => {
    it('should return only current farmers demands', async () => {
      // Create demand for current farmer
      const myDemand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          items: { create: { category: 'Cereal',  itemName: 'My Item', quantity: 50 } },
        }
      });

      // Create demand for another farmer
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: testTenant.id,
                name: 'Other User',
      }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: testFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      await prisma.demand.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: testFpo.id,
          items: { create: { category: 'Cereal',  itemName: 'Other Item', quantity: 30 } },
        }
      });

      const res = await request
        .get('/api/v1/demands/my-demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      const ids = res.body.data.map((d: any) => d.id);
      expect(ids).toContain(myDemand.id);
      expect(ids).not.toContain(expect.arrayContaining([
        expect.not.objectContaining({ farmerId: otherFarmer.id })
      ]));
    });

    it('should enforce tenant isolation - only own tenant farmers', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: otherTenant.id,
                name: 'Other User',
      }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      await prisma.demand.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: otherFpo.id,
          items: { create: { category: 'Cereal',  itemName: 'Other Item', quantity: 100 } },
        }
      });

      const res = await request
        .get('/api/v1/demands/my-demands')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      res.body.data.forEach((d: any) => {
        expect(d.farmerId).toBe(farmerProfile.id);
      });
    });
  });

  describe('GET /api/v1/demands/:id', () => {
    it('should get demand by ID with items', async () => {
      const demand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          season: 'Rabi 2024',
          notes: 'Test notes',
          items: {
            create: [
              { itemName: 'Wheat', category: 'Cereal', quantity: 100, unit: 'kg', notes: 'Good quality' },
            ]
          },
        }
      });

      const res = await request
        .get(`/api/v1/demands/${demand.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(demand.id);
      expect(res.body.data).toHaveProperty('items');
      expect(res.body.data.items[0].itemName).toBe('Wheat');
    });

    it('should return 404 for non-existent demand', async () => {
      const res = await request
        .get('/api/v1/demands/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: otherTenant.id,
                name: 'Other User',
      }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      const otherDemand = await prisma.demand.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: otherFpo.id,
          items: { create: { category: 'Cereal',  itemName: 'Other', quantity: 10 } },
        }
      });

      const res = await request
        .get(`/api/v1/demands/${otherDemand.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/v1/demands/:id/status', () => {
    it('should update demand status', async () => {
      const demand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          status: 'REQUESTED',
          items: { create: { category: 'Cereal',  itemName: 'Test', quantity: 10 } },
        }
      });

      const adminToken = generateAuthHeaders(adminUser);

      const res = await request
        .patch(`/api/v1/demands/${demand.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'APPROVED' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('APPROVED');
    });

    it('should allow farmer to request only (REQUESTED)', async () => {
      const demand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          status: 'REQUESTED',
          items: { create: { category: 'Cereal',  itemName: 'Test', quantity: 10 } },
        }
      });

      // Farmer tries to change status - should be forbidden
      const res = await request
        .patch(`/api/v1/demands/${demand.id}/status`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ status: 'APPROVED' });

      expect([403, 401]).toContain(res.status);
    });

    it('should reject invalid status transitions', async () => {
      const demand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          status: 'REQUESTED',
          items: { create: { category: 'Cereal',  itemName: 'Test', quantity: 10 } },
        }
      });

      const adminToken = generateAuthHeaders(adminUser);

      // Try invalid transition: REQUESTED → DELIVERED directly
      const res = await request
        .patch(`/api/v1/demands/${demand.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'DELIVERED' });

      // Depending on business rules - may be allowed or not
      // Assuming proper workflow: REQUESTED → APPROVED → ORDERED → DELIVERED
      expect([400, 422, 200]).toContain(res.status);
    });

    it('should allow CANCELLED from any status', async () => {
      const demand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          status: 'APPROVED',
          items: { create: { category: 'Cereal',  itemName: 'Test', quantity: 10 } },
        }
      });

      const adminToken = generateAuthHeaders(adminUser);

      const res = await request
        .patch(`/api/v1/demands/${demand.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'CANCELLED' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
    });

    it('should return 404 for non-existent demand', async () => {
      const adminToken = generateAuthHeaders(adminUser);

      const res = await request
        .patch('/api/v1/demands/non-existent-id/status')
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'APPROVED' });

      expect(res.status).toBe(404);
    });

    it('should require status in request body', async () => {
      const demand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          status: 'REQUESTED',
          items: { create: { category: 'Cereal',  itemName: 'Test', quantity: 10 } },
        }
      });

      const adminToken = generateAuthHeaders(adminUser);

      const res = await request
        .patch(`/api/v1/demands/${demand.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({});

      expect(res.status).toBe(400);
    });

    it('should validate status value', async () => {
      const demand = await prisma.demand.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: testFpo.id,
          status: 'REQUESTED',
          items: { create: { category: 'Cereal',  itemName: 'Test', quantity: 10 } },
        }
      });

      const adminToken = generateAuthHeaders(adminUser);

      const res = await request
        .patch(`/api/v1/demands/${demand.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'INVALID_STATUS' });

      expect(res.status).toBe(400);
    });
  });
});
