import { PrismaClient, RoleType } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding FPO Platform database...');

  // 1. Create Roles
  const roles: RoleType[] = ['SUPER_ADMIN', 'FPO_ADMIN', 'CEO', 'FARMER', 'SUPPLIER', 'BUYER', 'PROJECT_TEAM', 'STOCK_HANDLER'];
  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role },
      update: {},
      create: { name: role, permissions: getPermissions(role) },
    });
  }
  console.log('✅ Roles seeded');

  // 2. Create Default Tenant
  const tenant = await prisma.tenant.upsert({
    where: { subdomain: 'default' },
    update: {},
    create: { name: 'Default FPO Organization', subdomain: 'default' },
  });
  console.log('✅ Default tenant created');

  // 3. Create Super Admin
  const adminPassword = await bcrypt.hash('admin@123', 12);
  const admin = await prisma.user.upsert({
    where: { mobile: '9999999999' },
    update: {},
    create: {
      mobile: '9999999999',
      name: 'Super Admin',
      email: 'admin@fpoplatform.in',
      password: adminPassword,
      tenantId: tenant.id,
      roles: {
        create: { role: { connect: { name: 'SUPER_ADMIN' } } },
      },
    },
  });
  console.log(`✅ Super Admin created (mobile: 9999999999, password: admin@123)`);

  // 4. Create sample FPO
  const fpo = await prisma.fPO.create({
    data: {
      name: 'Baif Farmer Producer Organization',
      hindiName: 'बैफ किसान उत्पादक संगठन',
      registrationNumber: 'FPO-MH-2024-001',
      address: 'Pune, Maharashtra',
      district: 'Pune',
      state: 'Maharashtra',
      tenantId: tenant.id,
    },
  });
  console.log('✅ Sample FPO created');

  // 5. Create sample villages
  const villageData = [
    { name: 'Rajapur', district: 'Pune', state: 'Maharashtra', pincode: '412108' },
    { name: 'Shirwal', district: 'Satara', state: 'Maharashtra', pincode: '412801' },
    { name: 'Wai', district: 'Satara', state: 'Maharashtra', pincode: '412803' },
  ];
  const villages = [];
  for (const v of villageData) {
    const village = await prisma.village.create({ data: v });
    villages.push(village);
  }
  console.log('✅ Sample villages created');

  // 6. Create sample crops
  const cropData = [
    { name: 'Rice', hindiName: 'चावल', category: 'Cereals', season: 'Kharif' },
    { name: 'Wheat', hindiName: 'गेहूं', category: 'Cereals', season: 'Rabi' },
    { name: 'Soybean', hindiName: 'सोयाबीन', category: 'Oilseeds', season: 'Kharif' },
    { name: 'Cotton', hindiName: 'कपास', category: 'Cash Crops', season: 'Kharif' },
    { name: 'Sugarcane', hindiName: 'गन्ना', category: 'Cash Crops', season: 'Annual' },
    { name: 'Onion', hindiName: 'प्याज', category: 'Vegetables', season: 'Rabi' },
    { name: 'Tomato', hindiName: 'टमाटर', category: 'Vegetables', season: 'Kharif' },
  ];
  for (const crop of cropData) {
    await prisma.crop.upsert({
      where: { name: crop.name },
      update: {},
      create: crop,
    });
  }
  console.log('✅ Sample crops created');

  // 7. Create CEO user
  const ceoPassword = await bcrypt.hash('ceo@123', 12);
  await prisma.user.upsert({
    where: { mobile: '9888888888' },
    update: {},
    create: {
      mobile: '9888888888',
      name: 'FPO CEO',
      email: 'ceo@fpoplatform.in',
      password: ceoPassword,
      tenantId: tenant.id,
      roles: { create: { role: { connect: { name: 'CEO' } } } },
    },
  });
  console.log('✅ CEO user created (mobile: 9888888888, password: ceo@123)');

  // 8. Create FPO Admin
  const fpoAdminPwd = await bcrypt.hash('fpoadmin@123', 12);
  await prisma.user.upsert({
    where: { mobile: '9777777777' },
    update: {},
    create: {
      mobile: '9777777777',
      name: 'FPO Admin',
      email: 'fpoadmin@fpoplatform.in',
      password: fpoAdminPwd,
      tenantId: tenant.id,
      roles: { create: { role: { connect: { name: 'FPO_ADMIN' } } } },
    },
  });
  console.log('✅ FPO Admin created (mobile: 9777777777, password: fpoadmin@123)');

  console.log('\n🎉 Seeding complete! FPO Platform is ready.');
}

function getPermissions(role: RoleType): any {
  const perms: Record<string, string[]> = {
    SUPER_ADMIN: ['*'],
    FPO_ADMIN: ['farmers:*', 'demands:*', 'inventory:*', 'suppliers:*', 'buyers:*', 'procurement:*', 'sales:*', 'finance:*', 'reports:read', 'dashboard:read'],
    CEO: ['dashboard:*', 'reports:*', 'farmers:read', 'procurement:approve', 'sales:read', 'finance:read'],
    FARMER: ['profile:*', 'demands:create', 'demands:read', 'produce:*', 'orders:read', 'payments:read'],
    SUPPLIER: ['profile:*', 'catalog:*', 'quotations:*', 'po:read', 'dispatch:update'],
    BUYER: ['profile:*', 'produce:read', 'orders:*', 'payments:read'],
    PROJECT_TEAM: ['farmers:read', 'reports:read', 'dashboard:read'],
    STOCK_HANDLER: ['inventory:*', 'grn:*'],
  };
  return perms[role] || [];
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
