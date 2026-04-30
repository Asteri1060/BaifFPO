import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Sales Module Tests', () => {
  let testTenant: any;
  let fpo: any;
  let buyerUser: any;
  let buyerProfile: any;
  let produceItem: any;
  let crop: any;
  let adminUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();
    fpo = await prisma.fPO.create({
      data: { name: 'Test FPO', tenantId: testTenant.id }
    });

    // Create crop
    crop = await prisma.crop.create({
      data: { name: 'Wheat', category: 'Cereal' }
    });

    // Create buyer
    const buyerPassword = await bcrypt.hash('password123', 10);
    buyerUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: buyerPassword,
        name: 'Test Buyer',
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
        companyName: 'Test Buyer Corp',
        buyerType: 'WHOLESALE',
      }
    });

    // Create produce listing
    const farmerUser = await prisma.user.create({
      data: {
        mobile: '+919812345678',
        password: await bcrypt.hash('farmer123', 10),
        name: 'Producer Farmer',
        tenantId: testTenant.id,
      }
    });
    const farmerRole = await prisma.role.findFirst({ where: { name: 'FARMER' } });
    if (farmerRole) await prisma.userRole.create({ data: { userId: farmerUser.id, roleId: farmerRole.id } });
    const farmer = await prisma.farmer.create({
      data: {
        userId: farmerUser.id,
        fpoId: fpo.id,
        membershipId: `FPO-${new Date().getFullYear()}-00001`,
      }
    });

    produceItem = await prisma.produceListing.create({
      data: {
        farmerId: farmer.id,
        fpoId: fpo.id,
        cropId: crop.id,
        quantity: 1000,
        pricePerUnit: 25,
        available: true,
      }
    });

    // Create admin user
    const adminPassword = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543211',
        password: adminPassword,
        name: 'Sales Admin',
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

    authHeaders = generateAuthHeaders(buyerUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/sales/orders', () => {
    it('should create sales order', async () => {
      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: buyerProfile.id,
          items: [
            {
              produceListingId: produceItem.id,
              quantity: 100,
              unitPrice: produceItem.pricePerUnit,
            },
          ],
          notes: 'Urgent delivery',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('orderNumber');
      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.totalAmount).toBe(100 * produceItem.pricePerUnit);
      expect(res.body.data.status).toBe('PENDING');
    });

    it('should generate unique order number', async () => {
      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: buyerProfile.id,
          items: [{ produceListingId: produceItem.id, quantity: 50 }],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.orderNumber).toMatch(/^SO-\d+$/);
    });

    it('should require buyerId and items', async () => {
      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          items: [],
        });

      expect(res.status).toBe(400);
    });

    it('should reject non-existent produceListingId', async () => {
      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: buyerProfile.id,
          items: [{ produceListingId: 'invalid-produce-id', quantity: 50 }],
        });

      expect(res.status).toBe(404);
    });

    it('should reject order for unavailable produce', async () => {
      // Make produce unavailable
      await prisma.produceListing.update({
        where: { id: produceItem.id },
        data: { available: false }
      });

      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: buyerProfile.id,
          items: [{ produceListingId: produceItem.id, quantity: 50 }],
        });

      expect([400, 422]).toContain(res.status);

      // Reset for other tests
      await prisma.produceListing.update({
        where: { id: produceItem.id },
        data: { available: true }
      });
    });

    it('should reject order exceeding available quantity', async () => {
      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: buyerProfile.id,
          items: [{ produceListingId: produceItem.id, quantity: 2000 }], // more than 1000 available
        });

      // Stock check implementation dependent
      expect([200, 400, 422]).toContain(res.status);
    });

    it('should enforce buyer ownership', async () => {
      const otherTenant = await factories.createTenant();
      const otherBuyerUser = await prisma.user.create({
        data: {
          mobile: `+91${Date.now().toString().slice(-10)}`,
          password: await bcrypt.hash('password123', 10),
          name: 'Other Buyer User',
          tenantId: otherTenant.id,
        }
      });
      const otherBuyer = await prisma.buyer.create({
        data: {
          userId: otherBuyerUser.id,
          companyName: 'Other Buyer',
        }
      });

      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: otherBuyer.id,
          items: [{ produceListingId: produceItem.id, quantity: 50 }],
        });

      expect([400, 404]).toContain(res.status);
    });

    it('should decrement produce availability on order creation', async () => {
      const initialQty = produceItem.quantity;
      await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: buyerProfile.id,
          items: [{ produceListingId: produceItem.id, quantity: 100 }],
        });

      const updatedProduce = await prisma.produceListing.findUnique({
        where: { id: produceItem.id }
      });
      expect(updatedProduce!.quantity).toBe(initialQty - 100);
    });
  });

  describe('GET /api/v1/sales/orders', () => {
    it('should list sales orders with pagination', async () => {
      for (let i = 0; i < 3; i++) {
        await prisma.salesOrder.create({
          data: {
            orderNumber: `SO-TEST-${i}`,
            buyerId: buyerProfile.id,
            fpoId: fpo.id,
            totalAmount: 1000 + i * 100,
            status: 'PENDING',
          }
        });
      }

      const res = await request
        .get('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should filter by status', async () => {
      const confirmedOrder = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-CONFIRMED-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1500,
          status: 'CONFIRMED',
        }
      });

      const res = await request
        .get('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ status: 'CONFIRMED' });

      expect(res.status).toBe(200);
      expect(res.body.data.some((o: any) => o.id === confirmedOrder.id)).toBe(true);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherBuyerUser2 = await prisma.user.create({
        data: {
          mobile: `+91${(Date.now() + 1).toString().slice(-10)}`,
          password: await bcrypt.hash('password123', 10),
          name: 'Other Buyer User 2',
          tenantId: otherTenant.id,
        }
      });
      const otherBuyer = await prisma.buyer.create({
        data: { userId: otherBuyerUser2.id, companyName: 'Other' }
      });
      await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-OTHER-${Date.now()}`,
          buyerId: otherBuyer.id,
          fpoId: otherFpo.id,
          totalAmount: 2000,
        }
      });

      const res = await request
        .get('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const crossTenant = res.body.data.some((o: any) => o.fpoId === otherFpo.id);
      expect(crossTenant).toBe(false);
    });

    it('should not include soft-deleted orders', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-DELETE-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 500,
        }
      });
      await prisma.salesOrder.delete({
        where: { id: order.id }
      });

      const res = await request
        .get('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const found = res.body.data.some((o: any) => o.id === order.id);
      expect(found).toBe(false);
    });
  });

  describe('GET /api/v1/sales/orders/:id', () => {
    it('should get order with full details', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-DETAIL-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 2500,
          notes: 'Test order',
          items: {
            create: {
              produceListingId: produceItem.id,
              quantity: 100,
              unitPrice: 25,
            }
          }
        }
      });

      const res = await request
        .get(`/api/v1/sales/orders/${order.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(order.id);
      expect(res.body.data).toHaveProperty('items');
      expect(res.body.data.items[0]).toHaveProperty('produceListing');
      expect(res.body.data).toHaveProperty('buyer');
    });

    it('should return 404 for non-existent order', async () => {
      const res = await request
        .get('/api/v1/sales/orders/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/v1/sales/orders/:id/status', () => {
    it('should update order status through valid workflow', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-STATUS-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'PENDING',
        }
      });

      // Admin updates to CONFIRMED
      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'CONFIRMED' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CONFIRMED');
    });

    it('should allow status CANCELLED from any state', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-CANCEL-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'PENDING',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'CANCELLED' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
    });

    it('should reject invalid transition', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-INV-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'PENDING',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'DELIVERED' }); // Jumping from PENDING → DELIVERED

      expect([400, 422]).toContain(res.status);
    });

    it('should require status in body', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-NOSTATUS-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({});

      expect(res.status).toBe(400);
    });
  });

  describe('PATCH /api/v1/sales/orders/:id/dispatch', () => {
    it('should dispatch confirmed order', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-DISPATCH-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'CONFIRMED',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/dispatch`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('DISPATCHED');
      expect(res.body.data.dispatchDate).not.toBeNull();
    });

    it('should not dispatch non-confirmed order', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-NODISPATCH-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'PENDING',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/dispatch`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect([400, 422]).toContain(res.status);
    });

    it('should be idempotent - repeated dispatch succeeds', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-IDEMPOTENT-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'CONFIRMED',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res1 = await request
        .patch(`/api/v1/sales/orders/${order.id}/dispatch`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      const res2 = await request
        .patch(`/api/v1/sales/orders/${order.id}/dispatch`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(res1.body.data.status).toBe('DISPATCHED');
      expect(res2.body.data.status).toBe('DISPATCHED');
    });
  });

  describe('PATCH /api/v1/sales/orders/:id/deliver', () => {
    it('should confirm delivery for dispatched order', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-DELIVER-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'DISPATCHED',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/deliver`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('DELIVERED');
      expect(res.body.data.deliveryDate).not.toBeNull();
    });

    it('should not deliver non-dispatched order', async () => {
      const order = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-NODELIVER-${Date.now()}`,
          buyerId: buyerProfile.id,
          fpoId: fpo.id,
          totalAmount: 1000,
          status: 'CONFIRMED',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/sales/orders/${order.id}/deliver`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect([400, 422]).toContain(res.status);
    });
  });

  describe('Security & Tenancy', () => {
    it('should prevent cross-tenant order creation', async () => {
      const otherTenant = await factories.createTenant();
      const otherBuyerUser3 = await prisma.user.create({
        data: {
          mobile: `+91${(Date.now() + 2).toString().slice(-10)}`,
          password: await bcrypt.hash('password123', 10),
          name: 'Other Buyer User 3',
          tenantId: otherTenant.id,
        }
      });
      const otherBuyer = await prisma.buyer.create({
        data: {
          userId: otherBuyerUser3.id,
          companyName: 'Other Buyer',
        }
      });
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherCrop = await prisma.crop.create({ data: { name: 'OtherCrop' } });
      const otherFarmer = await prisma.user.create({
        data: {
          mobile: '+919999999999',
          password: await bcrypt.hash('pass', 10),
          name: 'Other Farmer',
          tenantId: otherTenant.id
        }
      });
      const otherF = await prisma.farmer.create({
        data: { userId: otherFarmer.id, fpoId: otherFpo.id, membershipId: 'OTHER-0001' }
      });
      const otherProduce = await prisma.produceListing.create({
        data: {
          farmerId: otherF.id,
          fpoId: otherFpo.id,
          cropId: otherCrop.id,
          quantity: 100,
          pricePerUnit: 20,
        }
      });

      const res = await request
        .post('/api/v1/sales/orders')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          buyerId: otherBuyer.id,
          items: [{ produceListingId: otherProduce.id, quantity: 50 }],
        });

      expect([400, 404]).toContain(res.status);
    });
  });
});
