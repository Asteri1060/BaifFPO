import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';

describe('Finance Module Tests', () => {
  let testTenant: any;
  let supplier: any;
  let buyer: any;
  let adminUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();

    // Create supplier user
    const supUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
        name: 'Test Supplier',
        tenantId: testTenant.id,
      },
    });
    const supRole = await prisma.role.findFirst({ where: { name: 'SUPPLIER' } });
    if (!supRole) throw new Error('SUPPLIER role not seeded');
    await prisma.userRole.create({ data: { userId: supUser.id, roleId: supRole.id } });

    supplier = await prisma.supplier.create({
      data: { userId: supUser.id, companyName: 'Supplier Corp', tenantId: testTenant.id },
    });

    // Create buyer user
    const buyerUser = await prisma.user.create({
      data: {
        mobile: '+919876543211',
        password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
        name: 'Test Buyer',
        tenantId: testTenant.id,
      },
    });
    const buyerRole = await prisma.role.findFirst({ where: { name: 'BUYER' } });
    if (!buyerRole) throw new Error('BUYER role not seeded');
    await prisma.userRole.create({ data: { userId: buyerUser.id, roleId: buyerRole.id } });

    buyer = await prisma.buyer.create({
      data: { userId: buyerUser.id, companyName: 'Buyer Corp', tenantId: testTenant.id },
    });

    // Create admin user
    const adminRole = await prisma.role.findFirst({ where: { name: 'FPO_ADMIN' } });
    if (!adminRole) throw new Error('FPO_ADMIN role not seeded');
    adminUser = await prisma.user.create({
      data: {
        mobile: '+919876543212',
        password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
        name: 'Finance Admin',
        tenantId: testTenant.id,
      },
    });
    await prisma.userRole.create({ data: { userId: adminUser.id, roleId: adminRole.id } });
    adminUser.roles = [{ role: { name: 'FPO_ADMIN' } }];

    authHeaders = generateAuthHeaders(adminUser);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/finance/invoices', () => {
    it('should create purchase invoice linked to PO', async () => {
      const fpo = await prisma.fPO.create({ data: { name: 'Finance FPO', tenantId: testTenant.id } });
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-INV-${Date.now()}`,
          fpoId: fpo.id,
          supplierId: supplier.id,
          totalAmount: 5000,
          taxAmount: 500,
          status: 'DELIVERED',
          tenantId: testTenant.id,
        },
      });

      const res = await request
        .post('/api/v1/finance/invoices')
        .set(authHeaders)
        .send({
          purchaseOrderId: po.id,
          subtotal: 5000,
          taxAmount: 500,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.type).toBe('PURCHASE');
      expect(res.body.data.purchaseOrderId).toBe(po.id);
    });

    it('should create sales invoice linked to SO', async () => {
      const fpo = await prisma.fPO.create({ data: { name: 'Sales FPO', tenantId: testTenant.id } });
      const so = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-INV-${Date.now()}`,
          buyerId: buyer.id,
          fpoId: fpo.id,
          totalAmount: 3000,
          status: 'DELIVERED',
          tenantId: testTenant.id,
        },
      });

      const res = await request
        .post('/api/v1/finance/invoices')
        .set(authHeaders)
        .send({
          salesOrderId: so.id,
          subtotal: 3000,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.salesOrderId).toBe(so.id);
    });

    it('should require exactly one of PO or SO', async () => {
      const res = await request
        .post('/api/v1/finance/invoices')
        .set(authHeaders)
        .send({ subtotal: 1000 });

      expect(res.status).toBe(400);
    });

    it('should reject both PO and SO set', async () => {
      const fpo = await prisma.fPO.create({ data: { name: 'Both FPO', tenantId: testTenant.id } });
      const po = await prisma.purchaseOrder.create({
        data: { poNumber: `PO-BOTH-${Date.now()}`, fpoId: fpo.id, supplierId: supplier.id, totalAmount: 1000, tenantId: testTenant.id },
      });
      const so = await prisma.salesOrder.create({
        data: { orderNumber: `SO-BOTH-${Date.now()}`, buyerId: buyer.id, fpoId: fpo.id, totalAmount: 1000, tenantId: testTenant.id },
      });

      const res = await request
        .post('/api/v1/finance/invoices')
        .set(authHeaders)
        .send({ purchaseOrderId: po.id, salesOrderId: so.id, subtotal: 1000 });

      expect(res.status).toBe(400);
    });

    it('should validate PO belongs to tenant', async () => {
      const otherTenant = await factories.createTenant();
      const otherFpo = await prisma.fPO.create({ data: { name: 'Other FPO', tenantId: otherTenant.id } });
      const otherPo = await prisma.purchaseOrder.create({
        data: {
          poNumber: `PO-OTHER-${Date.now()}`,
          fpoId: otherFpo.id,
          supplierId: supplier.id,
          totalAmount: 1000,
          tenantId: otherTenant.id,
        },
      });

      const res = await request
        .post('/api/v1/finance/invoices')
        .set(authHeaders)
        .send({ purchaseOrderId: otherPo.id, subtotal: 1000 });

      expect([400, 404]).toContain(res.status);
    });
  });

  describe('GET /api/v1/finance/invoices', () => {
    it('should list invoices with filters', async () => {
      await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-LIST-${Date.now()}`,
          type: 'PURCHASE',
          subtotal: 5000,
          totalAmount: 5500,
          status: 'PENDING',
          tenantId: testTenant.id,
        },
      });

      const res = await request
        .get('/api/v1/finance/invoices')
        .set(authHeaders)
        .query({ page: '1', limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.meta).toHaveProperty('total');
    });

    it('should filter by type and status', async () => {
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-FILTER-${Date.now()}`,
          type: 'SALES',
          subtotal: 3000,
          totalAmount: 3000,
          status: 'COMPLETED',
          tenantId: testTenant.id,
        },
      });

      const res = await request
        .get('/api/v1/finance/invoices')
        .set(authHeaders)
        .query({ type: 'SALES', status: 'COMPLETED' });

      expect(res.status).toBe(200);
      const found = res.body.data.some((inv: any) => inv.id === invoice.id);
      expect(found).toBe(true);
    });
  });

  describe('GET /api/v1/finance/invoices/:id', () => {
    it('should get invoice with payments', async () => {
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-DETAIL-${Date.now()}`,
          type: 'PURCHASE',
          subtotal: 5000,
          totalAmount: 5500,
          tenantId: testTenant.id,
        },
      });

      const res = await request
        .get(`/api/v1/finance/invoices/${invoice.id}`)
        .set(authHeaders);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(invoice.id);
      expect(res.body.data).toHaveProperty('payments');
    });
  });

  describe('POST /api/v1/finance/payments', () => {
    it('should record payment for invoice', async () => {
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-PAY-${Date.now()}`,
          type: 'SALES',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
          tenantId: testTenant.id,
        },
      });

      const res = await request
        .post('/api/v1/finance/payments')
        .set(authHeaders)
        .send({
          invoiceId: invoice.id,
          amount: 500,
          paymentMethod: 'UPI',
          idempotencyKey: `pay-${Date.now()}`,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(Number(res.body.data.amount)).toBe(500);
      expect(res.body.data.status).toBe('COMPLETED');
    });

    it('should return same payment on duplicate idempotencyKey', async () => {
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-IDEMP-${Date.now()}`,
          type: 'PURCHASE',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
          tenantId: testTenant.id,
        },
      });

      const idempotencyKey = `dup-${Date.now()}`;

      const res1 = await request
        .post('/api/v1/finance/payments')
        .set(authHeaders)
        .send({ invoiceId: invoice.id, amount: 500, idempotencyKey });

      const res2 = await request
        .post('/api/v1/finance/payments')
        .set(authHeaders)
        .send({ invoiceId: invoice.id, amount: 500, idempotencyKey });

      // Both should succeed — idempotent returns existing payment
      expect(res1.status).toBe(201);
      expect([200, 201]).toContain(res2.status);
      // Same payment ID returned
      expect(res1.body.data.id).toBe(res2.body.data.id);
    });

    it('should require invoiceId or party reference', async () => {
      const res = await request
        .post('/api/v1/finance/payments')
        .set(authHeaders)
        .send({ amount: 100 });

      expect(res.status).toBe(400);
    });

    it('should update invoice status when fully paid', async () => {
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-FULLPAY-${Date.now()}`,
          type: 'SALES',
          subtotal: 1000,
          totalAmount: 1000,
          status: 'PENDING',
          tenantId: testTenant.id,
        },
      });

      await request
        .post('/api/v1/finance/payments')
        .set(authHeaders)
        .send({ invoiceId: invoice.id, amount: 1000 });

      const updated = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      if (!updated) throw new Error('Invoice disappeared after payment');
      expect(updated.status).toBe('COMPLETED');
    });
  });

  describe('GET /api/v1/finance/summary', () => {
    it('should return financial summary with correct fields', async () => {
      const res = await request
        .get('/api/v1/finance/summary')
        .set(authHeaders);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('totalRevenue');
      expect(res.body.data).toHaveProperty('totalExpenses');
      // Keys from getFinancialSummary service:
      expect(res.body.data).toHaveProperty('totalReceivables');
      expect(res.body.data).toHaveProperty('totalPayables');
    });

    it('should only aggregate own tenant data', async () => {
      const otherTenant = await factories.createTenant();
      await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-OTHERSUM-${Date.now()}`,
          type: 'SALES',
          subtotal: 99999,
          totalAmount: 99999,
          status: 'COMPLETED',
          tenantId: otherTenant.id,
        },
      });

      const res = await request
        .get('/api/v1/finance/summary')
        .set(authHeaders);

      expect(res.status).toBe(200);
      expect(Number(res.body.data.totalRevenue)).toBeLessThan(99999);
    });
  });
});
