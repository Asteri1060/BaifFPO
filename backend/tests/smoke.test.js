import { describe, it, expect } from 'vitest';
const prisma = require('../src/config/db');

describe('Smoke Test', () => {
  it('should verify that the environment is ready', () => {
    expect(true).toBe(true);
  });

  it('should have access to prisma client', () => {
    expect(prisma).toBeDefined();
  });
});
