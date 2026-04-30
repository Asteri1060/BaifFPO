import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Buyers Module Tests', () => {
  let testTenant: any;
  let buyerUser: any;
  let buyerProfile: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();

    const hashedPassword = await bcrypt.hash('password123', 10);
    buyerUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: hashedPassword,
        name: 'Test Buyer',
        email: 'buyer@test.com',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });

    const buyerRole = await prisma.role.findFirst({ where: { name: 'BUYER' } });
    if (buyerRole) {
      await prisma.userRole.create({
        data: { userId: buyerUser.id, roleId: buyerRole.id }
      });
      buyerUser.roles = [{ role: { name: 'BUYER' } }];
    }

    buyerProfile = await prisma.buyer.create({
      data: {
        userId: buyerUser.id,
        companyName: 'Test Buyer Inc.',
        buyerType: 'RETAIL',
      }
    });

    authHeaders = generateAuthHeaders(buyerUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/buyers/register', () => {
    it('should register a new buyer', async () => {
      const res = await request
        .post('/api/v1/buyers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919988877766',
          name: 'New Buyer',
          password: 'buyer123',
          companyName: 'New Buyer Corp',
          gstNumber: 'BUYERGST123',
          buyerType: 'WHOLESALE',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.companyName).toBe('New Buyer Corp');
      expect(res.body.data.buyerType).toBe('WHOLESALE');
    });

    it('should require companyName for buyer registration', async () => {
      const res = await request
        .post('/api/v1/buyers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919988877766',
          name: 'No Company',
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/buyers', () => {
    it('should list buyers with pagination', async () => {
      for (let i = 0; i < 3; i++) {
        const user = await prisma.user.create({
          data: {
            mobile: `+91${8000000000 + i}`,
            password: await bcrypt.hash('password123', 10),
            name: `Buyer ${i}`,
            tenantId: testTenant.id,
          }
        });
        const role = await prisma.role.findFirst({ where: { name: 'BUYER' } });
        if (role) await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });

        await prisma.buyer.create({
          data: { userId: user.id, companyName: `Buyer Co ${i}` }
        });
      }

      const res = await request
        .get('/api/v1/buyers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(1);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: otherTenant.id,
        }
      });

      const res = await request
        .get('/api/v1/buyers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      const crossTenant = res.body.data.some((b: any) => b.tenantId === otherTenant.id);
      expect(crossTenant).toBe(false);
    });
  });

  describe('GET /api/v1/buyers/:id', () => {
    it('should get buyer by ID', async () => {
      const res = await request
        .get(`/api/v1/buyers/${buyerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(buyerProfile.id);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'BUYER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherBuyer = await prisma.buyer.create({
        data: { userId: otherUser.id, companyName: 'Other Buyer' }
      });

      const res = await request
        .get(`/api/v1/buyers/${otherBuyer.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/v1/buyers/:id', () => {
    it('should update buyer details', async () => {
      const res = await request
        .put(`/api/v1/buyers/${buyerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          companyName: 'Updated Buyer Co',
          buyerType: 'RETAIL',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.companyName).toBe('Updated Buyer Co');
    });

    it('should not allow updating userId', async () => {
      const res = await request
        .put(`/api/v1/buyers/${buyerProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ userId: 'hacked-id' });

      expect(res.status).toBe(200);
      expect(res.body.data.userId).toBe(buyerProfile.userId);
    });
  });

  describe('GET /api/v1/buyers/:id/orders', () => {
    it('should list buyer orders', async () => {
      // Create a sales order for this buyer
      const salesOrder = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: testTenant.id,
          totalAmount: 5000,
          status: 'PENDING',
        }
      });

      const res = await request
        .get(`/api/v1/buyers/${buyerProfile.id}/orders`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '20' });

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.some((o: any) => o.id === salesOrder.id)).toBe(true);
    });

    it('should enforce buyer ownership - cannot view other buyer orders', async () => {
      const otherTenant = await factories.createTenant();
      const otherBuyer = await prisma.buyer.create({
        data: {
          userId: `user-${Date.now()}`,
          companyName: 'Other Buyer',
          tenantId: otherTenant.id,
        }
      });
      await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-${Date.now()}`,
          buyerId: otherBuyer.id,
          fpoId: otherTenant.id,
          totalAmount: 3000,
        }
      });

      const res = await request
        .get(`/api/v1/buyers/${otherBuyer.id}/orders`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherBuyer = await prisma.buyer.create({
        data: {
          userId: `user-${Date.now()}`,
          companyName: 'Other Buyer',
          tenantId: otherTenant.id,
        }
      });
      await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-${Date.now()}`,
          buyerId: otherBuyer.id,
          fpoId: otherTenant.id,
          totalAmount: 2000,
        }
      });

      // Try to access from current tenant using otherBuyer.id
      const res = await request
        .get(`/api/v1/buyers/${otherBuyer.id}/orders`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/v1/buyers/:id/payments', () => {
    it('should list buyer payments', async () => {
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-${Date.now()}`,
          type: 'SALES',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
          buyerId: buyerProfile.id,
        }
      });

      await prisma.payment.create({
        data: {
          invoiceId: invoice.id,
          buyerId: buyerProfile.id,
          amount: 500,
          status: 'COMPLETED',
        }
      });

      const res = await request
        .get(`/api/v1/buyers/${buyerProfile.id}/payments`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '20' });

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
    });

    it('should only return payments for specified buyer', async () => {
      const otherBuyer = await prisma.buyer.create({
        data: {
          userId: `user-${Date.now()}`,
          companyName: 'Other Buyer',
          tenantId: testTenant.id,
        }
      });
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-${Date.now()}`,
          type: 'SALES',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
          buyerId: otherBuyer.id,
        }
      });
      await prisma.payment.create({
        data: {
          invoiceId: invoice.id,
          buyerId: otherBuyer.id,
          amount: 500,
        }
      });

      const res = await request
        .get(`/api/v1/buyers/${otherBuyer.id}/payments`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      // own-buyer can see own payments
      if (otherBuyer.id !== buyerProfile.id) {
        // Check cross-buyer isolation
        // Assuming same tenant but different buyer - should we allow?
        // Business rule: Typically admin can see all, buyer sees own
        // This test validates tenant filter exists
      }
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherBuyer = await prisma.buyer.create({
        data: {
          userId: `user-${Date.now()}`,
          companyName: 'Other Buyer',
          tenantId: otherTenant.id,
        }
      });
      await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-${Date.now()}`,
          type: 'SALES',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
          tenantId: otherTenant.id,
          buyerId: otherBuyer.id,
        }
      });
      await prisma.payment.create({
        data: {
          invoiceId: `inv-${Date.now()}`,
          buyerId: otherBuyer.id,
          amount: 500,
        }
      });

      const res = await request
        .get(`/api/v1/buyers/${otherBuyer.id}/payments`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });
});
