import request from 'supertest';
import app from '../../app';
import { factories, generateAuthHeaders, cleanupTestData } from './test-utils';
import prisma from '../../config/db';

// Re-export commonly used utilities
export default request(app);
export { factories, generateAuthHeaders, cleanupTestData, prisma };
