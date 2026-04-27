import prisma from '../../config/db';

export class DashboardService {
  async getCeoDashboard() {
    const [
      totalFarmers, activeFarmers, totalBuyers, totalSuppliers,
      openSalesOrders, pendingPOs, totalRevenue, outstandingPayments,
      recentDemands, demandTrends,
    ] = await Promise.all([
      (prisma as any).farmer.count(),
      (prisma as any).farmer.count({ where: { isActive: true } }),
      (prisma as any).buyer.count(),
      (prisma as any).supplier.count(),
      (prisma as any).salesOrder.count({ where: { status: { in: ['PENDING', 'CONFIRMED', 'DISPATCHED'] } } }),
      (prisma as any).purchaseOrder.count({ where: { status: { in: ['DRAFT', 'SENT'] } } }),
      (prisma as any).payment.aggregate({ _sum: { amount: true }, where: { status: 'COMPLETED', buyerId: { not: null } } }),
      (prisma as any).invoice.aggregate({ _sum: { totalAmount: true }, where: { status: { in: ['PENDING', 'PARTIAL'] } } }),
      (prisma as any).demand.count({ where: { status: 'REQUESTED' } }),
      (prisma as any).demand.groupBy({ by: ['status'], _count: true }),
    ]);

    return {
      totalFarmers,
      activeFarmers,
      totalBuyers,
      totalSuppliers,
      openSalesOrders,
      pendingPOs,
      totalRevenue: totalRevenue._sum?.amount || 0,
      outstandingPayments: outstandingPayments._sum?.totalAmount || 0,
      recentDemands,
      demandTrends,
    };
  }

  async getOperationsDashboard() {
    const [
      pendingDeliveries, inventoryAlerts, procurementPipeline,
      recentOrders, recentGRNs,
    ] = await Promise.all([
      (prisma as any).salesOrder.count({ where: { status: 'DISPATCHED' } }),
      (prisma as any).inventory.findMany({
        where: { reorderLevel: { not: null } },
        select: { id: true, itemName: true, quantity: true, reorderLevel: true },
      }),
      (prisma as any).purchaseOrder.findMany({
        where: { status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] } },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { supplier: { include: { user: { select: { name: true } } } } },
      }),
      (prisma as any).salesOrder.findMany({
        take: 10, orderBy: { createdAt: 'desc' },
        include: { buyer: { include: { user: { select: { name: true } } } } },
      }),
      (prisma as any).goodsReceipt.findMany({
        take: 5, orderBy: { createdAt: 'desc' },
        include: { purchaseOrder: { select: { poNumber: true } } },
      }),
    ]);

    const lowStockItems = inventoryAlerts.filter((item: any) => item.quantity <= (item.reorderLevel || 0));

    return {
      pendingDeliveries,
      lowStockAlerts: lowStockItems.length,
      lowStockItems,
      procurementPipeline,
      recentOrders,
      recentGRNs,
    };
  }

  async getFarmerReport(fpoId?: string, startDate?: string, endDate?: string) {
    const where: any = {};
    if (fpoId) where.fpoId = fpoId;

    const farmers = await (prisma as any).farmer.findMany({
      where,
      include: {
        user: { select: { name: true, mobile: true } },
        village: { select: { name: true } },
        demands: { select: { status: true } },
        payments: { select: { amount: true, status: true } },
      },
    });

    return farmers.map((f: any) => ({
      id: f.id,
      membershipId: f.membershipId,
      name: f.user.name,
      village: f.village?.name,
      totalDemands: f.demands.length,
      totalPayments: f.payments.filter((p: any) => p.status === 'COMPLETED').length,
      totalAmount: f.payments.filter((p: any) => p.status === 'COMPLETED').reduce((sum: number, p: any) => sum + parseFloat(p.amount), 0),
    }));
  }

  async getCropSalesReport(fpoId?: string) {
    const where: any = {};
    if (fpoId) where.fpoId = fpoId;

    const listings = await (prisma as any).produceListing.findMany({
      where,
      include: {
        crop: true,
        salesItems: { include: { salesOrder: { select: { status: true, totalAmount: true } } } },
      },
    });

    // Aggregate by crop
    const cropMap: Record<string, any> = {};
    for (const l of listings) {
      const cropName = l.crop?.name || 'Unknown';
      if (!cropMap[cropName]) cropMap[cropName] = { crop: cropName, totalListed: 0, totalSold: 0, revenue: 0 };
      cropMap[cropName].totalListed += l.quantity;
      for (const si of l.salesItems) {
        cropMap[cropName].totalSold += si.quantity;
        cropMap[cropName].revenue += parseFloat(si.unitPrice) * si.quantity;
      }
    }

    return Object.values(cropMap);
  }

  async getProcurementReport(fpoId?: string) {
    const where: any = {};
    if (fpoId) where.fpoId = fpoId;

    return (prisma as any).purchaseOrder.findMany({
      where,
      include: {
        supplier: { include: { user: { select: { name: true } } } },
        items: { include: { supplierProduct: true } },
        _count: { select: { goodsReceipts: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getVillagePerformance() {
    const villages = await (prisma as any).village.findMany({
      include: {
        farmers: {
          include: {
            demands: { select: { status: true } },
            produceListings: { select: { quantity: true, pricePerUnit: true } },
          },
        },
      },
    });

    return villages.map((v: any) => ({
      village: v.name,
      district: v.district,
      totalFarmers: v.farmers.length,
      totalDemands: v.farmers.reduce((sum: number, f: any) => sum + f.demands.length, 0),
      totalProduceListings: v.farmers.reduce((sum: number, f: any) => sum + f.produceListings.length, 0),
    }));
  }
}
