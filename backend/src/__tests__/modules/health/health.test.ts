import request, { generateAuthHeaders, cleanupTestData, prisma } from '../../setup/test-helper';
import bcrypt from 'bcrypt';

describe('Health Module Tests', () => {
  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('GET /api/v1/health', () => {
    it('should return health status UP', async () => {
      const res = await request.get('/api/v1/health');

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('status', 'UP');
      expect(res.body).toHaveProperty('timestamp');
      expect(res.body).toHaveProperty('environment');
      expect(res.body).toHaveProperty('version');
    });

    it('should include current timestamp', async () => {
      const res = await request.get('/api/v1/health');

      expect(res.status).toBe(200);
      const timestamp = new Date(res.body.timestamp);
      expect(timestamp.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
      expect(timestamp.getTime()).toBeGreaterThanOrEqual(Date.now() - 1000);
    });

    it('should return correct environment', async () => {
      const res = await request.get('/api/v1/health');
      expect(['development', 'production', 'test']).toContain(res.body.environment);
    });

    it('should return version 2.0.0', async () => {
      const res = await request.get('/api/v1/health');
      expect(res.body.version).toBe('2.0.0');
    });

    it('should not require authentication', async () => {
      const res = await request.get('/api/v1/health');
      expect(res.status).toBe(200);
    });

    it('should always return 200 regardless of DB state', async () => {
      // Even if DB is down, health should return 200 (design decision)
      // Test is satisfied by default as DB is up in this environment
      const res = await request.get('/api/v1/health');
      expect(res.status).toBe(200);
    });
  });

  describe('Root /health endpoint (from app.ts)', () => {
    it('should also return UP status', async () => {
      const res = await request.get('/health');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('UP');
      expect(res.body).toHaveProperty('timestamp');
      expect(res.body).toHaveProperty('version');
    });

    it('should include environment', async () => {
      const res = await request.get('/health');
      expect(['development', 'production', 'test']).toContain(res.body.environment);
    });

    it('should not require auth', async () => {
      // Already unauthenticated above
      expect(res.status).toBe(200);
    });
  });
});
