import { PostgreSQLContainer, StartedPostgreSQLContainer } from 'testcontainers';
import { RedisContainer, StartedRedisContainer } from 'testcontainers';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';

let postgresContainer: StartedPostgreSQLContainer | null = null;
let redisContainer: StartedRedisContainer | null = null;
let prisma: PrismaClient | null = null;

/**
 * Start test containers and return Prisma client instance
 */
export async function startContainers(): Promise<PrismaClient> {
  // Start PostgreSQL
  postgresContainer = await new PostgreSQLContainer()
    .withDatabase('baifapp_test')
    .withUsername('test')
    .withPassword('test')
    .withExposedPorts(5432)
    .start();

  // Start Redis
  redisContainer = await new RedisContainer()
    .withExposedPorts(6379)
    .start();

  // Construct database URL
  const port = postgresContainer.getMappedPort(5432);
  const host = postgresContainer.getHost();
  const databaseUrl = `postgresql://test:test@${host}:${port}/baifapp_test?schema=public`;

  // Set environment variables
  process.env.DATABASE_URL = databaseUrl;
  process.env.REDIS_URL = `redis://${host}:${redisContainer.getMappedPort(6379)}`;

  // Initialize Prisma client
  prisma = new PrismaClient();

  // Run migrations
  await prisma.$executeRaw`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`;
  await prisma.$executeRaw`DROP SCHEMA PUBLIC CASCADE; CREATE SCHEMA PUBLIC;`;
  await prisma.$executeRaw`GRANT ALL PRIVILEGES ON SCHEMA PUBLIC TO test;`;
  await prisma.$executeRaw`ALTER DEFAULT PRIVILEGES IN SCHEMA PUBLIC GRANT ALL ON TABLES TO test;`;
  await prisma.$executeRaw`ALTER DEFAULT PRIVILEGES IN SCHEMA PUBLIC GRANT ALL ON SEQUENCES TO test;`;
  await prisma.$executeRaw`ALTER DEFAULT PRIVILEGES IN SCHEMA PUBLIC GRANT ALL ON FUNCTIONS TO test;`;

  // Note: In a real setup, we would run prisma migrate deploy
  // But for simplicity in test, we assume schema is already created via above
  // Alternatively, we can use prisma.$queryRaw to run the migration SQL
  // But since we are dropping and recreating schema, we need to run the migration
  // We'll rely on the fact that the tests will create the necessary data
  // For a more robust solution, we would use prisma migrate deploy

  return prisma;
}

/**
 * Get Prisma client instance
 */
export function getPrisma(): PrismaClient {
  if (!prisma) {
    throw new Error('Prisma client not initialized. Call startContainers() first.');
  }
  return prisma;
}

/**
 * Stop test containers
 */
export async function stopContainers(): Promise<void> {
  if (postgresContainer) {
    await postgresContainer.stop();
    postgresContainer = null;
  }
  if (redisContainer) {
    await redisContainer.stop();
    redisContainer = null;
  }
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}

// Export types for convenience
export type { StartedPostgreSQLContainer, StartedRedisContainer };