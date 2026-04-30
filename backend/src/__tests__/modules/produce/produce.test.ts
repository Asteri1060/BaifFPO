import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Produce Module Tests', () => {
  let testTenant: any;
  let fpo: any;
  let farmerUser: any;
  let farmerProfile: any;
  let crop: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();
    fpo = await prisma.fPO.create({
      data: { name: 'Test FPO', tenantId: testTenant.id }
    });

    // Create crop
    crop = await prisma.crop.create({
      data: { name: 'Wheat', hindiName: 'गेहूँ', category: 'Cereal' }
    });

    // Create farmer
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
        fpoId: fpo.id,
        membershipId: `FPO-${new Date().getFullYear()}-00001`,
      }
    });

    authHeaders = generateAuthHeaders(farmerUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/produce', () => {
    it('should create produce listing', async () => {
      const res = await request
        .post('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          cropId: crop.id,
          quantity: 500,
          unit: 'kg',
          pricePerUnit: 25.50,
          qualityGrade: 'A',
          harvestDate: new Date().toISOString(),
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantity).toBe(500);
      expect(res.body.data.pricePerUnit).toBe(25.50);
      expect(res.body.data.available).toBe(true);
      expect(res.body.data.farmerId).toBe(farmerProfile.id);
    });

    it('should accept produce without qualityGrade', async () => {
      const res = await request
        .post('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          cropId: crop.id,
          quantity: 200,
          pricePerUnit: 30,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.qualityGrade).toBeNull();
    });

    it('should require farmerId, cropId, quantity, pricePerUnit', async () => {
      const res = await request
        .post('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          quantity: 100,
          pricePerUnit: 20,
        });

      expect(res.status).toBe(400);
    });

    it('should reject negative quantity', async () => {
      const res = await request
        .post('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          cropId: crop.id,
          quantity: -50,
          pricePerUnit: 20,
        });

      expect([400, 422]).toContain(res.status);
    });

    it('should reject negative pricePerUnit', async () => {
      const res = await request
        .post('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          cropId: crop.id,
          quantity: 50,
          pricePerUnit: -20,
        });

      expect([400, 422]).toContain(res.status);
    });

    it('should reject non-existent cropId', async () => {
      const res = await request
        .post('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: farmerProfile.id,
          cropId: 'non-existent-crop',
          quantity: 50,
          pricePerUnit: 20,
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
          name: 'Other User',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });

      const res = await request
        .post('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          farmerId: otherFarmer.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 20,
        });

      expect([400, 404]).toContain(res.status);
    });

    it('should generate unique available=true by default', async () => {
      // Create multiple produce and check initial state
      for (let i = 0; i < 3; i++) {
        await request
          .post('/api/v1/produce')
          .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
          .set('X-Tenant-Id', testTenant.id)
          .send({
            farmerId: farmerProfile.id,
            cropId: crop.id,
            quantity: 100,
            pricePerUnit: 20,
          });
      }

      const res = await request
        .get('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      res.body.data.forEach((p: any) => {
        expect(p.available).toBe(true);
      });
    });
  });

  describe('GET /api/v1/produce', () => {
    it('should list produce with filters', async () => {
      await prisma.produceListing.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: fpo.id,
          cropId: crop.id,
          quantity: 300,
          pricePerUnit: 22,
          available: true,
        }
      });

      const res = await request
        .get('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10', fpoId: fpo.id, available: 'true' });

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    it('should filter by cropId', async () => {
      const res = await request
        .get('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ cropId: crop.id });

      expect(res.status).toBe(200);
      res.body.data.forEach((p: any) => {
        expect(p.cropId).toBe(crop.id);
      });
    });

    it('should filter by availability', async () => {
      // Create unavailable item
      await prisma.produceListing.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: fpo.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 20,
          available: false,
        }
      });

      const res = await request
        .get('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ available: 'true' });

      expect(res.status).toBe(200);
      const unavailableFound = res.body.data.some((p: any) => p.available === false);
      expect(unavailableFound).toBe(false);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          name: 'Other User',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      await prisma.produceListing.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: otherFpo.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 20,
        }
      });

      const res = await request
        .get('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const crossTenant = res.body.data.some((p: any) => p.farmerId === otherFarmer.id);
      expect(crossTenant).toBe(false);
    });

    it('should not include soft-deleted produce', async () => {
      const item = await prisma.produceListing.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: fpo.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 20,
        }
      });
      await prisma.produceListing.update({
        where: { id: item.id },
        data: { deletedAt: new Date() }
      });

      const res = await request
        .get('/api/v1/produce')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const found = res.body.data.some((p: any) => p.id === item.id);
      expect(found).toBe(false);
    });
  });

  describe('GET /api/v1/produce/:id', () => {
    it('should get produce by ID', async () => {
      const produce = await prisma.produceListing.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: fpo.id,
          cropId: crop.id,
          quantity: 250,
          pricePerUnit: 24,
          qualityGrade: 'B',
        }
      });

      const res = await request
        .get(`/api/v1/produce/${produce.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(produce.id);
      expect(res.body.data.qualityGrade).toBe('B');
    });

    it('should return 404 for non-existent produce', async () => {
      const res = await request
        .get('/api/v1/produce/non-existent-id')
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
          name: 'Other User',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      const otherProduce = await prisma.produceListing.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: otherFpo.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 20,
        }
      });

      const res = await request
        .get(`/api/v1/produce/${otherProduce.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/v1/produce/:id', () => {
    let produceItem: any;

    beforeAll(async () => {
      produceItem = await prisma.produceListing.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: fpo.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 25,
          qualityGrade: 'C',
        }
      });
    });

    it('should update produce details', async () => {
      const res = await request
        .put(`/api/v1/produce/${produceItem.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          quantity: 300,
          pricePerUnit: 28.50,
          qualityGrade: 'A',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.quantity).toBe(300);
      expect(res.body.data.pricePerUnit).toBe(28.50);
      expect(res.body.data.qualityGrade).toBe('A');
    });

    it('should not allow updating farmerId or fpoId', async () => {
      const res = await request
        .put(`/api/v1/produce/${produceItem.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          farmerId: 'hacked-farmer-id',
          fpoId: 'hacked-fpo-id',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.farmerId).toBe(farmerProfile.id);
    });

    it('should return 404 for non-existent item', async () => {
      const res = await request
        .put('/api/v1/produce/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ quantity: 50 });

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/v1/produce/:id/availability', () => {
    let produceItem: any;

    beforeAll(async () => {
      produceItem = await prisma.produceListing.create({
        data: {
          farmerId: farmerProfile.id,
          fpoId: fpo.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 25,
          available: true,
        }
      });
    });

    it('should toggle availability to false', async () => {
      const res = await request
        .patch(`/api/v1/produce/${produceItem.id}/availability`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.available).toBe(false);
    });

    it('should toggle back to true', async () => {
      // Toggle twice
      await request
        .patch(`/api/v1/produce/${produceItem.id}/availability`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);
      await request
        .patch(`/api/v1/produce/${produceItem.id}/availability`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      const res = await request
        .get(`/api/v1/produce/${produceItem.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.body.data.available).toBe(true);
    });

    it('should return 404 for non-existent item', async () => {
      const res = await request
        .patch('/api/v1/produce/non-existent-id/availability')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should not toggle soft-deleted item', async () => {
      await prisma.produceListing.update({
        where: { id: produceItem.id },
        data: { deletedAt: new Date() }
      });

      const res = await request
        .patch(`/api/v1/produce/${produceItem.id}/availability`)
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
          name: 'Other User',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'FARMER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherFarmer = await prisma.farmer.create({
        data: { userId: otherUser.id, fpoId: otherFpo.id, membershipId: 'OTHER-2024-00001' }
      });
      const otherProduce = await prisma.produceListing.create({
        data: {
          farmerId: otherFarmer.id,
          fpoId: otherFpo.id,
          cropId: crop.id,
          quantity: 100,
          pricePerUnit: 20,
        }
      });

      const res = await request
        .patch(`/api/v1/produce/${otherProduce.id}/availability`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('Authorization & Edge Cases', () => {
    it('should require authentication for all endpoints', async () => {
      const endpoints = [
        ['POST', '/api/v1/produce'],
        ['GET', '/api/v1/produce'],
        ['GET', `/api/v1/produce/test-id`],
        ['PUT', `/api/v1/produce/test-id`],
        ['PATCH', `/api/v1/produce/test-id/availability`],
      ];

      for (const [method, endpoint] of endpoints) {
        let res;
        if (method === 'POST') {
          res = await request.post(endpoint).send({ farmerId: 'test', cropId: 'test', quantity: 10, pricePerUnit: 10 });
        } else if (method === 'PUT') {
          res = await request.put(endpoint).send({ quantity: 20 });
        } else if (method === 'PATCH') {
          res = await request.patch(endpoint);
        } else {
          res = await request.get(endpoint);
        }
        expect(res.status).toBe(401);
      }
    });
  });
});
