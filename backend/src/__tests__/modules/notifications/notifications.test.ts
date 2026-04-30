import request, { factories, generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';

describe('Notifications Module Tests', () => {
  let testTenant: any;
  let user: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();
    user = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
        name: 'Test User',
        tenantId: testTenant.id,
      },
    });

    // FIX: createMany requires a `data` key
    await prisma.notification.createMany({
      data: [
        {
          userId: user.id,
          tenantId: testTenant.id,
          title: 'New Order',
          message: 'You have a new order',
          type: 'ORDER',
          read: false,
        },
        {
          userId: user.id,
          tenantId: testTenant.id,
          title: 'Payment Received',
          message: 'Payment of ₹5000 received',
          type: 'PAYMENT',
          read: false,
        },
        {
          userId: user.id,
          tenantId: testTenant.id,
          title: 'System Update',
          message: 'System will undergo maintenance',
          type: 'SYSTEM',
          read: true,
        },
      ],
    });

    authHeaders = generateAuthHeaders(user);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('GET /api/v1/notifications', () => {
    it('should list user notifications', async () => {
      const res = await request
        .get('/api/v1/notifications')
        .set(authHeaders);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    it('should only return own notifications', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112233',
          password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
          name: 'Other User',
          tenantId: otherTenant.id,
        },
      });
      await prisma.notification.createMany({
        data: [{
          userId: otherUser.id,
          tenantId: otherTenant.id,
          title: 'Other Notification',
          message: 'Not for you',
        }],
      });

      const res = await request
        .get('/api/v1/notifications')
        .set(authHeaders);

      expect(res.status).toBe(200);
      const crossUser = res.body.data.some((n: any) => n.userId === otherUser.id);
      expect(crossUser).toBe(false);
    });

    it('should not include other tenant notifications', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112244',
          password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
          name: 'Other',
          tenantId: otherTenant.id,
        },
      });
      await prisma.notification.create({
        data: {
          userId: otherUser.id,
          tenantId: otherTenant.id,
          title: 'Other Tenant Notif',
          message: 'Should not leak',
        },
      });

      const res = await request
        .get('/api/v1/notifications')
        .set(authHeaders);

      expect(res.status).toBe(200);
      const leaked = res.body.data.some((n: any) => n.title === 'Other Tenant Notif');
      expect(leaked).toBe(false);
    });

    it('should require authentication', async () => {
      const res = await request.get('/api/v1/notifications');
      expect(res.status).toBe(401);
    });
  });

  describe('PATCH /api/v1/notifications/:id/read', () => {
    it('should mark notification as read', async () => {
      const notification = await prisma.notification.findFirst({
        where: { userId: user.id, read: false },
      });
      // Fail fast if no notification found
      if (!notification) throw new Error('No unread notification found for test user');

      const res = await request
        .patch(`/api/v1/notifications/${notification.id}/read`)
        .set(authHeaders);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should prevent marking other user notification as read', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112255',
          password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
          name: 'Other',
          tenantId: otherTenant.id,
        },
      });
      const otherNotif = await prisma.notification.create({
        data: {
          userId: otherUser.id,
          tenantId: otherTenant.id,
          title: 'Other Notif',
          message: 'Should be blocked',
          read: false,
        },
      });

      const res = await request
        .patch(`/api/v1/notifications/${otherNotif.id}/read`)
        .set(authHeaders);

      // Must be 403 or 404 — not 200
      expect([403, 404]).toContain(res.status);

      // Verify still unread in DB
      const stillUnread = await prisma.notification.findUnique({ where: { id: otherNotif.id } });
      if (!stillUnread) throw new Error('Notification was deleted unexpectedly');
      expect(stillUnread.read).toBe(false);
    });

    it('should return 404 for non-existent notification', async () => {
      const res = await request
        .patch('/api/v1/notifications/non-existent-id/read')
        .set(authHeaders);

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/v1/notifications/read-all', () => {
    it('should mark all user notifications as read', async () => {
      await prisma.notification.create({
        data: {
          userId: user.id,
          tenantId: testTenant.id,
          title: 'New Unread',
          message: '',
          read: false,
        },
      });

      const res = await request
        .patch('/api/v1/notifications/read-all')
        .set(authHeaders);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const unreadCount = await prisma.notification.count({
        where: { userId: user.id, read: false },
      });
      expect(unreadCount).toBe(0);
    });

    it('should only mark own notifications as read', async () => {
      const otherTenant = await factories.createTenant();
      const otherUser = await prisma.user.create({
        data: {
          mobile: '+919900112266',
          password: '$2b$10$KIXyWzOq6Mc3Yg6pVdqHW.5xGHrfvQqCqS8gMOlQcVqj6U/UFbPyO',
          name: 'Other',
          tenantId: otherTenant.id,
        },
      });
      await prisma.notification.create({
        data: {
          userId: otherUser.id,
          tenantId: otherTenant.id,
          title: 'Other Unread',
          message: '',
          read: false,
        },
      });

      await request
        .patch('/api/v1/notifications/read-all')
        .set(authHeaders);

      const otherUnread = await prisma.notification.count({
        where: { userId: otherUser.id, read: false },
      });
      // Other user's notification must remain unread
      expect(otherUnread).toBe(1);
    });
  });
});
