import prisma from './src/config/db';

async function test() {
  try {
    const tenantIdentifier = 'default';
    const tenant = await (prisma as any).tenant.findFirst({
      where: {
        OR: [
          { id: tenantIdentifier },
          { subdomain: tenantIdentifier }
        ],
        isActive: true
      }
    });
    console.log("Tenant:", tenant);
  } catch(e: any) {
    console.error("PRISMA ERROR:", e.message);
  } finally {
    await prisma.$disconnect();
  }
}

test();
