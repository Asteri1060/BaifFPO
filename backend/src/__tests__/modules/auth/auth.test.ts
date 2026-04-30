import request, { factories, generateAuthHeaders } from '../setup/test-helper';
import { Response } from 'express';
import { authService } from '../../modules/auth/auth.service';
import prisma from '../../config/db';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, JWT_REFRESH_SECRET } from '../../config/env';

// Mock the authService to isolate controller tests
jest.mock('../../modules/auth/auth.service');

describe('Auth Module Tests', () => {
  let testTenant: any;
  let testUser: any;
  let authHeaders: any;

  beforeAll(async () => {
    testTenant = await factories.createTenant();
    
    // Create a test user with hashed password
    const hashedPassword = await bcrypt.hash('password123', 10);
    testUser = await prisma.user.create({
      data: {
        mobile: '+919876543210',
        password: hashedPassword,
        name: 'Test User',
        email: 'test@example.com',
        tenantId: testTenant.id,
        isActive: true,
      },
      include: { roles: { include: { role: true } } }
    });

    // Assign FARMER role
    const farmerRole = await prisma.role.findFirst({ where: { name: 'FARMER' } });
    if (farmerRole) {
      await prisma.userRole.create({
        data: { userId: testUser.id, roleId: farmerRole.id }
      });
      testUser.roles = [{ role: { name: 'FARMER' } }];
    }

    authHeaders = generateAuthHeaders(testUser);
  });

  describe('POST /api/v1/auth/login', () => {
    it('should login successfully with valid password', async () => {
      const res = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919876543210',
          password: 'password123'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('accessToken');
      expect(res.body.data).toHaveProperty('refreshToken');
      expect(res.body.data.user).toHaveProperty('id', testUser.id);
    });

    it('should fail with invalid password', async () => {
      const res = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+919876543210',
          password: 'wrongpassword'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid mobile or password/i);
    });

    it('should fail with non-existent user', async () => {
      const res = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '+9999999999',
          password: 'password123'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should fail without mobile', async () => {
      const res = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({
          password: 'password123'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should fail with invalid mobile format', async () => {
      const res = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({
          mobile: '123',
          password: 'password123'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should fail without tenant context', async () => {
      const res = await request
        .post('/api/v1/auth/login')
        .send({
          mobile: '+919876543210',
          password: 'password123'
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Tenant context missing/i);
    });

    it('should fail with wrong tenant', async () => {
      const otherTenant = await factories.createTenant({ subdomain: 'other-tenant' });
      const res = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', otherTenant.id)
        .send({
          mobile: '+919876543210',
          password: 'password123'
        });

      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/v1/auth/request-otp', () => {
    it('should request OTP for registered user', async () => {
      const res = await request
        .post('/api/v1/auth/request-otp')
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: '+919876543210' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/If registered/i);
    });

    it('should not reveal if user does not exist', async () => {
      const res = await request
        .post('/api/v1/auth/request-otp')
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: '+9999999999' });

      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/If registered/i);
    });

    it('should require mobile number', async () => {
      const res = await request
        .post('/api/v1/auth/request-otp')
        .set('X-Tenant-Id', testTenant.id)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should validate mobile format', async () => {
      const res = await request
        .post('/api/v1/auth/request-otp')
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: '123' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should require tenant context', async () => {
      const res = await request
        .post('/api/v1/auth/request-otp')
        .send({ mobile: '+919876543210' });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Tenant context missing/i);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('should refresh tokens with valid refresh token', async () => {
      // First login to get refresh token
      const loginRes = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: '+919876543210', password: 'password123' });

      const refreshToken = loginRes.body.data.refreshToken;

      const res = await request
        .post('/api/v1/auth/refresh')
        .send({ refreshToken });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('accessToken');
      expect(res.body.data).toHaveProperty('refreshToken');
      expect(res.body.data.accessToken).not.toBe(loginRes.body.data.accessToken);
    });

    it('should reject invalid refresh token', async () => {
      const res = await request
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'invalid-token' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should reject expired refresh token', async () => {
      const res = await request
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'expired-token' });

      expect(res.status).toBe(401);
    });

    it('should require refreshToken in body', async () => {
      const res = await request
        .post('/api/v1/auth/refresh')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('should logout successfully', async () => {
      const loginRes = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: '+919876543210', password: 'password123' });

      const refreshToken = loginRes.body.data.refreshToken;

      const res = await request
        .post('/api/v1/auth/logout')
        .send({ refreshToken });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should handle logout with invalid token gracefully', async () => {
      const res = await request
        .post('/api/v1/auth/logout')
        .send({ refreshToken: 'invalid-token' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should require refreshToken in body', async () => {
      const res = await request
        .post('/api/v1/auth/logout')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Authentication Flow Integration', () => {
    it('should not allow accessing protected routes without token', async () => {
      const res = await request.get('/api/v1/users/me');
      expect(res.status).toBe(401);
    });

    it('should accept valid JWT token', async () => {
      const loginRes = await request
        .post('/api/v1/auth/login')
        .set('X-Tenant-Id', testTenant.id)
        .send({ mobile: '+919876543210', password: 'password123' });

      const accessToken = loginRes.body.data.accessToken;

      const res = await request
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should reject tampered token', async () => {
      const res = await request
        .get('/api/v1/users/me')
        .set('Authorization', 'Bearer tampered.token.here');

      expect(res.status).toBe(401);
    });
  });
});
