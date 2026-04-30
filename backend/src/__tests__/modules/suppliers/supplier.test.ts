import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Suppliers Module Tests', () => {
  let testTenant: any;
  let supplierUser: any;
  let supplierProfile: any;
  let adminUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();

    // Create supplier user
    const hashedPassword = await bcrypt.hash('password123', 10);
    supplierUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: hashedPassword,
        name: 'Test Supplier',
        email: 'supplier@test.com',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });

    const supplierRole = await prisma.role.findFirst({ where: { name: 'SUPPLIER' } });
    if (supplierRole) {
      await prisma.userRole.create({
        data: { userId: supplierUser.id, roleId: supplierRole.id }
      });
      supplierUser.roles = [{ role: { name: 'SUPPLIER' } }];
    }

    supplierProfile = await prisma.supplier.create({
      data: {
        userId: supplierUser.id,
        companyName: 'Test Supplier Co.',
        gstNumber: 'GST123456',
        kycVerified: false,
      }
    });

    // Create admin user
    const adminPassword = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543211',
        password: adminPassword,
        name: 'Admin User',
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

    authHeaders = generateAuthHeaders(supplierUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/suppliers/register', () => {
    it('should register a new supplier', async () => {
      const res = await request
        .post('/api/v1/suppliers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919988877766',
          name: 'New Supplier',
          password: 'supplier123',
          companyName: 'New Supplier Pvt Ltd',
          gstNumber: 'GST999999',
          address: 'Supplier Address',
          district: 'Test District',
          state: 'Test State',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.companyName).toBe('New Supplier Pvt Ltd');
      expect(res.body.data.kycVerified).toBe(false);
    });

    it('should accept minimal supplier data', async () => {
      const res = await request
        .post('/api/v1/suppliers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919900001111',
          name: 'Minimal Supplier',
          companyName: 'Minimal Co',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.companyName).toBe('Minimal Co');
      expect(res.body.data.gstNumber).toBeNull();
    });

    it('should require mobile and companyName', async () => {
      const res = await request
        .post('/api/v1/suppliers/register')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          name: 'Missing Fields',
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/suppliers', () => {
    it('should list suppliers with pagination', async () => {
      for (let i = 0; i < 3; i++) {
        const user = await prisma.user.create({
          data: {
            mobile: `+91${9000000000 + i}`,
            password: await bcrypt.hash('password123', 10),
            name: `Supplier ${i}`,
            tenantId: testTenant.id,
          }
        });
        const role = await prisma.role.findFirst({ where: { name: 'SUPPLIER' } });
        if (role) await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });

        await prisma.supplier.create({
          data: {
            userId: user.id,
            companyName: `Supplier Company ${i}`,
          }
        });
      }

      const res = await request
        .get('/api/v1/suppliers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.meta.total).toBeGreaterThan(1);
    });

    it('should filter by search term', async () => {
      const res = await request
        .get('/api/v1/suppliers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ search: 'Test Supplier' });

      expect(res.status).toBe(200);
      expect(res.body.data.some((s: any) => s.companyName.includes('Test Supplier'))).toBe(true);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          name: 'Other Supplier User',
          tenantId: otherTenant.id,
        }
      });

      const res = await request
        .get('/api/v1/suppliers')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const crossTenant = res.body.data.some((s: any) => s.tenantId === otherTenant.id);
      expect(crossTenant).toBe(false);
    });
  });

  describe('GET /api/v1/suppliers/:id', () => {
    it('should get supplier by ID', async () => {
      const res = await request
        .get(`/api/v1/suppliers/${supplierProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(supplierProfile.id);
      expect(res.body.data.companyName).toBe('Test Supplier Co.');
    });

    it('should return 404 for non-existent supplier', async () => {
      const res = await request
        .get('/api/v1/suppliers/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          name: 'Other Supplier User',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'SUPPLIER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherSupplier = await prisma.supplier.create({
        data: { userId: otherUser.id, companyName: 'Other Supplier' }
      });

      const res = await request
        .get(`/api/v1/suppliers/${otherSupplier.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/v1/suppliers/:id', () => {
    it('should update supplier details', async () => {
      const res = await request
        .put(`/api/v1/suppliers/${supplierProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          companyName: 'Updated Supplier Co',
          gstNumber: 'UPDATEDGST123',
          address: 'Updated Address',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.companyName).toBe('Updated Supplier Co');
    });

    it('should not allow updating userId', async () => {
      const res = await request
        .put(`/api/v1/suppliers/${supplierProfile.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ userId: 'hacked-id' });

      expect(res.status).toBe(200);
      expect(res.body.data.userId).toBe(supplierProfile.userId);
    });
  });

  describe('POST /api/v1/suppliers/:id/products', () => {
    it('should add product to supplier catalog', async () => {
      const res = await request
        .post(`/api/v1/suppliers/${supplierProfile.id}/products`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          name: 'Test Product',
          category: 'Electronics',
          unitPrice: 99.99,
          inStock: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Test Product');
      expect(res.body.data.unitPrice).toBe(99.99);
      expect(res.body.data.supplierId).toBe(supplierProfile.id);
    });

    it('should require name and unitPrice', async () => {
      const res = await request
        .post(`/api/v1/suppliers/${supplierProfile.id}/products`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          category: 'Electronics',
        });

      expect(res.status).toBe(400);
    });

    it('should reject negative unitPrice', async () => {
      const res = await request
        .post(`/api/v1/suppliers/${supplierProfile.id}/products`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          name: 'Bad Product',
          unitPrice: -50,
        });

      expect(res.status).toBe(400);
    });

    it('should enforce supplier ownership - cannot add product to other supplier', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: await bcrypt.hash('password123', 10),
          name: 'Other Supplier User 2',
          tenantId: otherTenant.id,
        }
      });
      const role = await prisma.role.findFirst({ where: { name: 'SUPPLIER' } });
      if (role) await prisma.userRole.create({ data: { userId: otherUser.id, roleId: role.id } });
      const otherSupplier = await prisma.supplier.create({
        data: { userId: otherUser.id, companyName: 'Other Supplier' }
      });

      const res = await request
        .post(`/api/v1/suppliers/${otherSupplier.id}/products`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ name: 'Cross-tenant Product', unitPrice: 100 });

      expect([403, 404]).toContain(res.status);
    });
  });

  describe('GET /api/v1/suppliers/:id/products', () => {
    it('should list supplier products', async () => {
      await prisma.supplierProduct.create({
        data: {
          supplierId: supplierProfile.id,
          name: 'Product A',
          unitPrice: 25.50,
          inStock: true,
        }
      });
      await prisma.supplierProduct.create({
        data: {
          supplierId: supplierProfile.id,
          name: 'Product B',
          unitPrice: 75.00,
          inStock: false,
        }
      });

      const res = await request
        .get(`/api/v1/suppliers/${supplierProfile.id}/products`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBe(2);
    });

    it('should only return products for specified supplier', async () => {
      const otherSupplier = await prisma.supplier.create({
        data: { companyName: 'Other Supplier', userId: `user-${Date.now()}` }
      });
      await prisma.supplierProduct.create({
        data: { supplierId: otherSupplier.id, name: 'Other Product', unitPrice: 10 }
      });

      const res = await request
        .get(`/api/v1/suppliers/${supplierProfile.id}/products`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const otherProductInResults = res.body.data.some((p: any) => p.supplierId === otherSupplier.id);
      expect(otherProductInResults).toBe(false);
    });
  });

  describe('PUT /api/v1/suppliers/products/:productId', () => {
    it('should update supplier product', async () => {
      const product = await prisma.supplierProduct.create({
        data: {
          supplierId: supplierProfile.id,
          name: 'Old Product',
          unitPrice: 50,
        }
      });

      const res = await request
        .put(`/api/v1/suppliers/products/${product.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ name: 'Updated Product', unitPrice: 75.99 });

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Updated Product');
      expect(res.body.data.unitPrice).toBe(75.99);
    });

    it('should not allow updating supplierId', async () => {
      const product = await prisma.supplierProduct.create({
        data: {
          supplierId: supplierProfile.id,
          name: 'Test Product',
          unitPrice: 50,
        }
      });

      const otherTenant = await factories.createTenant();
      const res = await request
        .put(`/api/v1/suppliers/products/${product.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ supplierId: otherTenant.id });

      expect(res.status).toBe(200);
      expect(res.body.data.supplierId).toBe(supplierProfile.id);
    });

    it('should return 404 for non-existent product', async () => {
      const res = await request
        .put('/api/v1/suppliers/products/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({ name: 'Update' });

      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/v1/suppliers/quotations', () => {
    it('should submit a quotation with items', async () => {
      const product = await prisma.supplierProduct.create({
        data: {
          supplierId: supplierProfile.id,
          name: 'Quoted Product',
          unitPrice: 100,
        }
      });

      const res = await request
        .post('/api/v1/suppliers/quotations')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          notes: 'Test quotation',
          items: [
            { supplierProductId: product.id, quantity: 10, unitPrice: 95 },
            { supplierProductId: product.id, quantity: 5, unitPrice: 90 },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.items).toHaveLength(2);
      expect(res.body.data.totalAmount).toBeCloseTo(10 * 95 + 5 * 90, 2);
    });

    it('should require at least one item', async () => {
      const res = await request
        .post('/api/v1/suppliers/quotations')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          validUntil: new Date().toISOString(),
          items: [],
        });

      expect(res.status).toBe(400);
    });

    it('should reject invalid product references', async () => {
      const res = await request
        .post('/api/v1/suppliers/quotations')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          validUntil: new Date().toISOString(),
          items: [
            { supplierProductId: 'invalid-product-id', quantity: 10, unitPrice: 100 },
          ],
        });

      expect(res.status).toBe(404);
    });

    it('should enforce product ownership - cannot quote other supplier products', async () => {
      const otherSupplier = await prisma.supplier.create({
        data: { companyName: 'Other Supplier', userId: `user-${Date.now()}` }
      });
      const otherProduct = await prisma.supplierProduct.create({
        data: { supplierId: otherSupplier.id, name: 'Other Product', unitPrice: 100 }
      });

      const res = await request
        .post('/api/v1/suppliers/quotations')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          validUntil: new Date().toISOString(),
          items: [
            { supplierProductId: otherProduct.id, quantity: 10, unitPrice: 100 },
          ],
        });

      expect([403, 404]).toContain(res.status);
    });

    it('should reject past validUntil dates', async () => {
      const res = await request
        .post('/api/v1/suppliers/quotations')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          validUntil: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // yesterday
          items: [{ supplierProductId: supplierProfile.id, quantity: 10, unitPrice: 100 }],
        });

      // Business rule validation - depends on implementation
      expect([400, 422]).toContain(res.status);
    });
  });

  describe('GET /api/v1/suppliers/quotations/list', () => {
    it('should list quotations for supplier', async () => {
      // Create a quotation
      await prisma.quotation.create({
        data: {
          supplierId: supplierProfile.id,
          totalAmount: 1000,
          status: 'SUBMITTED',
          items: {
            create: [
              { supplierProductId: (await prisma.supplierProduct.findFirst({ where: { supplierId: supplierProfile.id } }))!.id, quantity: 10, unitPrice: 100 }
            ]
          }
        }
      });

      const res = await request
        .get('/api/v1/suppliers/quotations/list')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '20' });

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
    });

    it('should filter by status', async () => {
      const res = await request
        .get('/api/v1/suppliers/quotations/list')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ status: 'SUBMITTED' });

      expect(res.status).toBe(200);
      res.body.data.forEach((q: any) => {
        expect(q.status).toBe('SUBMITTED');
      });
    });
  });
});
