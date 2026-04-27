import { startContainers } from './test-db';

// Start containers and set global Prisma client
(async () => {
  const prisma = await startContainers();
  // @ts-ignore
  global.prisma = prisma;
})();