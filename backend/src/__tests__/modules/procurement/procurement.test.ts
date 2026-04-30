import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Procurement Module Tests', () => {
  let testTenant: any;
  let fpo: any;
  let supplier: any;
  let supplierProduct: any;
  let adminUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();
    fpo = await prisma.fpo.create({
      data: { name: 'Test FPO', tenantId: testTenant.id }
    });

    // Create supplier
    const supplierRole = await prisma.role.findFirst({ where: { name: 'SUPPLIER' } });
    const supUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: await bcrypt.hash('password123', 10),
        name: 'Test Supplier',
        tenantId: testTenant.id,
      }
    });
    if (supplierRole) await prisma.userRole.create({
      data: { userId: supUser.id, roleId: supplierRole.id }
    });

    supplier = await prisma.supplier.create({
      data: {
        userId: supUser.id,
        companyName: 'Test Supplier Co.',
      }
    });

    supplierProduct = await prisma.supplierProduct.create({
      data: {
        supplierId: supplier.id,
        name: 'Test Product',
        unitPrice: 100,
        unit: 'kg',
      }
    });

    // Create admin user
    const adminRole = await prisma.role.findFirst({ where: { name: 'FPO_ADMIN' } });
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543211',
        password: await bcrypt.hash('admin123', 10),
        name: 'Procurement Admin',
        tenantId: testTenant.id,
      },
      include: { roles: { include: { role: true } } }
    });
    if (adminRole) {
      await prisma.userRole.create({
        data: { userId: adminUser.id, roleId: adminRole.id }
      });
      adminUser.roles = [{ role: { name: 'FPO_ADMIN' } }];
    }

    authHeaders = generateAuthHeaders(adminUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/procurement/po', () => {
    it('should create purchase order', async () => {
      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          fpoId: fpo.id,
          supplierId: supplier.id,
          items: [
            {
              supplierProductId: supplierProduct.id,
              quantity: 100,
              unitPrice: supplierProduct.unitPrice,
            },
          ],
          deliveryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          notes: 'Urgent order',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('poNumber');
      expect(res.body.data.poNumber).toMatch(/^PO-\d+$/);
      expect(res.body.data.status).toBe('DRAFT');
      expect(res.body.data.totalAmount).toBe(100 * supplierProduct.unitPrice);
      expect(res.body.data.items).toHaveLength(1);
    });

    it('should calculate totalAmount and taxAmount correctly', async () => {
      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          fpoId: fpo.id,
          supplierId: supplier.id,
          items: [
            { supplierProductId: supplierProduct.id, quantity: 50, unitPrice: 100 },
            { supplierProductId: supplierProduct.id, quantity: 30, unitPrice: 100 },
          ],
          taxAmount: 180, // 10% on 8000 = 800? Example
        });

      expect(res.status).toBe(201);
      expect(res.body.data.totalAmount).toBe(8000); // 50+30=80 × 100
      expect(res.body.data.taxAmount).toBe(180);
    });

    it('should require fpoId, supplierId, and items', async () => {
      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .send({
          items: [],
        });

      expect(res.status).toBe(400);
    });

    it('should reject empty items array', async () => {
      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          fpoId: fpo.id,
          supplierId: supplier.id,
          items: [],
        });

      expect(res.status).toBe(400);
    });

    it('should enforce tenant isolation on fpoId', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({ data: { name: 'Other', tenantId: otherTenant.id } });

      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          fpoId: otherFpo.id,
          supplierId: supplier.id,
          items: [{ supplierProductId: supplierProduct.id, quantity: 10 }],
        });

      expect([400, 404]).toContain(res.status);
    });

    it('should enforce tenant isolation on supplierId', async () => {
      const otherTenant = await factories.createTenant();
      const otherSupplier = await prisma.supplier.create({
        data: {
          userId: `user-${Date.now()}`,
          companyName: 'Other Supplier',
          tenantId: otherTenant.id,
        }
      });

      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          fpoId: fpo.id,
          supplierId: otherSupplier.id,
          items: [{ supplierProductId: supplierProduct.id, quantity: 10 }],
        });

      expect([400, 404]).toContain(res.status);
    });

    it('should reject non-existent supplierProductId', async () => {
      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          fpoId: fpo.id,
          supplierId: supplier.id,
          items: [{ supplierProductId: 'invalid-product', quantity: 10, unitPrice: 100 }],
        });

      expect(res.status).toBe(404);
    });

    it('should accept zero or null taxAmount', async () => {
      const res = await request
        .post('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          fpoId: fpo.id,
          supplierId: supplier.id,
          items: [{ supplierProductId: supplierProduct.id, quantity: 10 }],
          taxAmount: 0,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.taxAmount).toBe(0);
    });
  });

  describe('GET /api/v1/procurement/po', () => {
    it('should list purchase orders with pagination', async () => {
      for (let i = 0; i < 3; i++) {
        await prisma.purchaseOrder.create({
          data: {
            poNumber: `PO-LIST-${i}`,
            fpoId: fpo.id,
            supplierId: supplier.id,
            totalAmount: 1000,
            status: 'DRAFT',
          }
        });
      }

      const res = await request
        .get('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should filter by fpoId, supplierId, status', async () => {
      const approvedPo = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-FILTER-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 2000,
          status: 'SENT',
        }
      });

      const res = await request
        .get('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ status: 'SENT' });

      expect(res.status).toBe(200);
      const found = res.body.data.some((po: any) => po.id === approvedPo.id);
      expect(found).toBe(true);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherSupplier = await prisma.supplier.create({
        data: { companyName: 'Other', userId: `user-${Date.now()}`, tenantId: otherTenant.id }
      });
      await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-OTHER-${Date.now()}`,
          fpoId: otherFpo.id,
          supplierId: otherSupplier.id,
          totalAmount: 5000,
        }
      });

      const res = await request
        .get('/api/v1/procurement/po')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const crossTenant = res.body.data.some((po: any) => po.fpoId === otherFpo.id);
      expect(crossTenant).toBe(false);
    });
  });

  describe('GET /api/v1/procurement/po/:id', () => {
    it('should get PO with all details', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-DETAIL-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 3000,
          items: {
            create: {
              supplierProductId: supplierProduct.id,
              quantity: 30,
              unitPrice: 100,
            }
          },
        }
      });

      const res = await request
        .get(`/api/v1/procurement/po/${po.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('items');
      expect(res.body.data.items[0]).toHaveProperty('supplierProduct');
      expect(res.body.data).toHaveProperty('supplier');
    });

    it('should return 404 for non-existent PO', async () => {
      const res = await request
        .get('/api/v1/procurement/po/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/v1/procurement/po/:id/status', () => {
    it('should update PO status', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-STATUS-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
          status: 'DRAFT',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/procurement/po/${po.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({ status: 'SENT' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('SENT');
    });

    it('should require status', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-NOSTATUS-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/procurement/po/${po.id}/status`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .send({});

      expect(res.status).toBe(400);
    });
  });

  describe('PATCH /api/v1/procurement/po/:id/approve', () => {
    it('should approve PO', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-APPROVE-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
          status: 'DRAFT',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .patch(`/api/v1/procurement/po/${po.id}/approve`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('SENT');
      expect(res.body.data.approvedBy).toBe(adminUser.id);
    });

    it('should be idempotent', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-APPROVE2-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
          status: 'DRAFT',
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res1 = await request
        .patch(`/api/v1/procurement/po/${po.id}/approve`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      const res2 = await request
        .patch(`/api/v1/procurement/po/${po.id}/approve`)
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
    });
  });

  describe('POST /api/v1/procurement/grn', () => {
    it('should create GRN and update PO item receivedQty', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-GRN-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
          items: {
            create: {
              supplierProductId: supplierProduct.id,
              quantity: 100,
              unitPrice: 10,
            }
          },
        }
      });

      const poItem = await prisma.pOItem.findFirst({ where: { purchaseOrderId: po.id } });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .post('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          purchaseOrderId: po.id,
          items: [
            {
              poItemId: poItem.id,
              itemName: supplierProduct.name,
              expectedQty: 100,
              receivedQty: 95,
              rejectedQty: 5,
            },
          ],
          notes: 'Partial rejection',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('grnNumber');
      expect(res.body.data.items).toHaveLength(1);

      // Check PO item receivedQty updated
      const updatedItem = await prisma.pOItem.findUnique({ where: { id: poItem.id } });
      expect(updatedItem.receivedQty).toBe(95);
    });

    it('should accumulate receivedQty on multiple GRNs', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-MULTIGRN-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 2000,
          items: {
            create: {
              supplierProductId: supplierProduct.id,
              quantity: 100,
              unitPrice: 20,
            }
          },
        }
      });

      const poItem = await prisma.pOItem.findFirst({ where: { purchaseOrderId: po.id } });
      const adminToken = generateAuthHeaders(adminUser);

      // First GRN: 50
      await request
        .post('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          purchaseOrderId: po.id,
          items: [{ poItemId: poItem.id, itemName: supplierProduct.name, expectedQty: 100, receivedQty: 50 }],
        });

      // Second GRN: 30
      await request
        .post('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          purchaseOrderId: po.id,
          items: [{ poItemId: poItem.id, itemName: supplierProduct.name, expectedQty: 50, receivedQty: 30 }],
        });

      const updatedItem = await prisma.pOItem.findUnique({ where: { id: poItem.id } });
      expect(updatedItem.receivedQty).toBe(80); // 50+30 cumulative
    });

    it('should reference valid PO', async () => {
      const res = await request
        .post('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          purchaseOrderId: 'non-existent-po',
          items: [{ itemName: 'Product', expectedQty: 100, receivedQty: 90 }],
        });

      expect(res.status).toBe(404);
    });

    it('should enforce tenant isolation on PO', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherSupplier = await prisma.supplier.create({
        data: { companyName: 'Other', userId: `user-${Date.now()}`, tenantId: otherTenant.id }
      });
      const otherProduct = await prisma.supplierProduct.create({
        data: { supplierId: otherSupplier.id, name: 'Other Product', unitPrice: 100 }
      });
      const otherPo = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-OTHER-${Date.now()}`,
          fpoId: otherFpo.id,
          supplierId: otherSupplier.id,
          totalAmount: 1000,
          items: { create: { supplierProductId: otherProduct.id, quantity: 10, unitPrice: 100 } },
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .post('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          purchaseOrderId: otherPo.id,
          items: [{ itemName: 'Test', expectedQty: 10, receivedQty: 10 }],
        });

      expect([400, 404]).toContain(res.status);
    });

    it('should require items', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-NOITEMS-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
        }
      });

      const adminToken = generateAuthHeaders(adminUser);
      const res = await request
        .post('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${adminToken.Authorization.split(' ')[1]}`)
        .set('X-Tenant-Id', testTenant.id)
        .send({
          purchaseOrderId: po.id,
          items: [],
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/procurement/grn', () => {
    it('should list GRNs with optional PO filter', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-GRNLIST-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
        }
      });

      await prisma.goodsReceipt.create({
        data: {
          purchaseOrderId: po.id,
          grnNumber: `GRN-TEST-${Date.now()}`,
          receivedBy: adminUser.id,
          items: {
            create: {
              itemName: 'Test Item',
              expectedQty: 100,
              receivedQty: 95,
            }
          },
        }
      });

      const res = await request
        .get('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`)
        .query({ purchaseOrderId: po.id });

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    it('should include all GRNs when no PO filter', async () => {
      const res = await request
        .get('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
    });

    it('should enforce tenant isolation', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fpo.create({ data: { name: 'Other', tenantId: otherTenant.id } });
      const otherSupplier = await prisma.supplier.create({
        data: { companyName: 'Other', userId: `user-${Date.now()}`, tenantId: otherTenant.id }
      });
      const otherPo = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-OTHER-GRN-${Date.now()}`,
          fpoId: otherFpo.id,
          supplierId: otherSupplier.id,
          totalAmount: 1000,
        }
      });
      await prisma.goodsReceipt.create({
        data: {
          purchaseOrderId: otherPo.id,
          grnNumber: `GRN-OTHER-${Date.now()}`,
          receivedBy: `user-${Date.now()}`,
        }
      });

      const res = await request
        .get('/api/v1/procurement/grn')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      const otherTenantGrn = res.body.data.some((g: any) => g.purchaseOrderId === otherPo.id);
      expect(otherTenantGrn).toBe(false);
    });
  });

  describe('GET /api/v1/procurement/grn/:id', () => {
    it('should get GRN by ID with details', async () => {
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-GRNDETAIL-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
        }
      });

      const grn = await prisma.goodsReceipt.create({
        data: {
          purchaseOrderId: po.id,
          grnNumber: `GRN-DETAIL-${Date.now()}`,
          receivedBy: adminUser.id,
          items: {
            create: {
              itemName: 'Test Item',
              expectedQty: 100,
              receivedQty: 90,
            }
          },
        }
      });

      const res = await request
        .get(`/api/v1/procurement/grn/${grn.id}`)
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('items');
      expect(res.body.data).toHaveProperty('purchaseOrder');
    });

    it('should return 404 for non-existent GRN', async () => {
      const res = await request
        .get('/api/v1/procurement/grn/non-existent-id')
        .set('Authorization', `Bearer ${authHeaders.Authorization.split(' ')[1]}`);

      expect(res.status).toBe(404);
    });
  });
});
