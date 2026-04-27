const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/db');
const bcrypt = require('bcrypt');

describe('Authentication E2E Tests', () => {
  let testUser;
  let testUserPassword = 'TestPassword@123';
  let refreshToken;

  // Setup - Create test user before tests
  beforeAll(async () => {
    // Clean up any existing test user
    await prisma.user.deleteMany({
      where: { mobile: '9876543210' }
    });

    // Create test user
    const hashedPassword = await bcrypt.hash(testUserPassword, 10);
    testUser = await prisma.user.create({
      data: {
        mobile: '9876543210',
        name: 'Test User',
        password: hashedPassword,
        role: 'USER',
      }
    });
  });

  // Cleanup after tests
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { mobile: '9876543210' }
    });
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user with valid credentials', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'newuser@example.com',
          name: 'New User',
          password: 'Password@123',
          role: 'USER'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('newuser@example.com');
      expect(response.body.data.user.password).toBeUndefined();

      // Cleanup
      await prisma.user.deleteMany({
        where: { email: 'newuser@example.com' }
      });
    });

    it('should reject registration with duplicate email', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'test@example.com',
          name: 'Duplicate User',
          password: 'Password@123',
          role: 'USER'
        });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('already exists');
    });

    it('should validate email format', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'invalid-email',
          name: 'Invalid User',
          password: 'Password@123',
          role: 'USER'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should validate password strength', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'weakpass@example.com',
          name: 'Weak Password User',
          password: 'weak',
          role: 'USER'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login with valid credentials', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@example.com',
          password: testUserPassword
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('test@example.com');
      expect(response.body.data.tokens.accessToken).toBeDefined();
      expect(response.body.data.tokens.refreshToken).toBeDefined();

      refreshToken = response.body.data.tokens.refreshToken;
    });

    it('should reject login with invalid password', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@example.com',
          password: 'WrongPassword123'
        });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Unauthorized');
    });

    it('should reject login with non-existent user', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'Password@123'
        });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/refresh-token', () => {
    it('should refresh access token with valid refresh token', async () => {
      // First login to get tokens
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@example.com',
          password: testUserPassword
        });

      const { refreshToken: validRefreshToken } = loginRes.body.data.tokens;

      // Now refresh
      const response = await request(app)
        .post('/api/auth/refresh-token')
        .set('Authorization', `Bearer ${validRefreshToken}`)
        .send();

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toBeDefined();
    });

    it('should reject refresh with invalid token', async () => {
      const response = await request(app)
        .post('/api/auth/refresh-token')
        .set('Authorization', 'Bearer invalid.token.here')
        .send();

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('should reject refresh without authorization header', async () => {
      const response = await request(app)
        .post('/api/auth/refresh-token')
        .send();

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout successfully', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@example.com',
          password: testUserPassword
        });

      const { accessToken } = loginRes.body.data.tokens;

      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .send();

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should reject logout without valid token', async () => {
      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', 'Bearer invalid.token')
        .send();

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });
});
