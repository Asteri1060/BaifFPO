import prisma from '../../config/db';

export class DashboardService {
  async getCeoDashboard(tenantId: string) {
    const [
      totalFarmers, activeFarmers, totalBuyers, totalSuppliers,
      openSalesOrders, pendingPOs, totalRevenue, outstandingPayments,
      recentDemands, demandTrends,
    ] = await Promise.all([
      prisma.farmer.count({ where: { deletedAt: null, fpo: { tenantId } } }),
      prisma.farmer.count({ where: { isActive: true, deletedAt: null, fpo: { tenantId } } }),
      prisma.buyer.count({ where: { user: { tenantId } } }),
      prisma.supplier.count({ where: { user: { tenantId } } }),
      prisma.salesOrder.count({ 
        where: { 
          status: { in: ['PENDING', 'CONFIRMED', 'DISPATCHED'] },
          fpo: { tenantId }
        } 
      }),
      prisma.purchaseOrder.count({ 
        where: { 
          status: { in: ['DRAFT', 'SENT'] },
          supplier: { user: { tenantId } }
        } 
      }),
      prisma.payment.aggregate({ 
        _sum: { amount: true }, 
        where: { 
          status: 'COMPLETED', 
          buyerId: { not: null },
          buyer: { user: { tenantId } } 
        } 
      }),
      prisma.invoice.aggregate({ 
        _sum: { totalAmount: true }, 
        where: { 
          status: { in: ['PENDING', 'PARTIAL'] },
          OR: [
            { salesOrder: { fpo: { tenantId } } },
            { purchaseOrder: { fpo: { tenantId } } }
          ]
        } 
      }),
      prisma.demand.count({ 
        where: { 
          status: 'REQUESTED',
          fpo: { tenantId }
        } 
      }),
      prisma.demand.groupBy({ 
        by: ['status'], 
        where: { fpo: { tenantId } },
        _count: true 
      }),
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

  async getOperationsDashboard(tenantId: string) {
    const [
      pendingDeliveries,
      inventoryAlerts,
      procurementPipeline,
      recentOrders,
      recentGRNs,
    ] = await Promise.all([
      prisma.salesOrder.count({ 
        where: { status: 'DISPATCHED', fpo: { tenantId } } 
      }),
      prisma.inventory.findMany({
        where: { 
          reorderLevel: { not: null },
          fpo: { tenantId } 
        },
        select: { id: true, itemName: true, quantity: true, reorderLevel: true },
      }),
      prisma.purchaseOrder.findMany({
        where: { 
          status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] },
          supplier: { user: { tenantId } }
        },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { 
          supplier: { include: { user: { select: { name: true } } } } 
        },
      }),
      prisma.salesOrder.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        where: { fpo: { tenantId } },
        include: { 
          buyer: { include: { user: { select: { name: true } } } } 
        },
      }),
      prisma.goodsReceipt.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        where: { purchaseOrder: { supplier: { user: { tenantId } } } },
        include: { 
          purchaseOrder: { 
            select: { poNumber: true } 
          } 
        },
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

  async getFarmerReport(tenantId: string, fpoId?: string, startDate?: string, endDate?: string) {
    const where: any = { fpo: { tenantId } };
    if (fpoId) where.fpoId = fpoId;
    // Optional date filtering could be added on createdAt

    const farmers = await prisma.farmer.findMany({
      where,
      include: {
        user: { select: { name: true, mobile: true } },
        village: { select: { name: true } },
        demands: { select: { status: true } },
        payments: { 
          where: {
            createdAt: {
              gte: startDate ? new Date(startDate) : undefined,
              lte: endDate ? new Date(endDate) : undefined,
            }
          },
          select: { amount: true, status: true } 
        },
      },
    });

    return farmers.map((f: any) => ({
      id: f.id,
      membershipId: f.membershipId,
      name: f.user.name,
      village: f.village?.name,
      totalDemands: f.demands.length,
      totalPayments: f.payments.filter((p: any) => p.status === 'COMPLETED').length,
      totalAmount: f.payments.filter((p: any) => p.status === 'COMPLETED')
        .reduce((sum: number, p: any) => sum + parseFloat(p.amount.toString()), 0),
    }));
  }

  async getCropSalesReport(tenantId: string, fpoId?: string) {
    const where: any = { fpo: { tenantId } };
    if (fpoId) where.fpoId = fpoId;

    const listings = await prisma.produceListing.findMany({
      where,
      include: {
        crop: true,
        salesItems: { 
          include: { 
            salesOrder: { 
              select: { status: true, totalAmount: true } 
            } 
          } 
        },
      },
    });

    // Aggregate by crop
    const cropMap: Record<string, any> = {};
    for (const l of listings) {
      const cropName = l.crop?.name || 'Unknown';
      if (!cropMap[cropName]) cropMap[cropName] = { crop: cropName, totalListed: 0, totalSold: 0, revenue: 0 };
      cropMap[cropName].totalListed += l.quantity;
      for (const si of l.salesItems) {
        if (si.salesOrder && si.salesOrder.status === 'DELIVERED') {
          cropMap[cropName].totalSold += si.quantity;
          cropMap[cropName].revenue += parseFloat(si.unitPrice.toString()) * si.quantity;
        }
      }
    }

    return Object.values(cropMap);
  }

  async getProcurementReport(tenantId: string, fpoId?: string) {
    const where: any = { supplier: { user: { tenantId } } };
    if (fpoId) where.fpoId = fpoId;

    return prisma.purchaseOrder.findMany({
      where,
      include: {
        supplier: { include: { user: { select: { name: true } } } },
        items: { include: { supplierProduct: true } },
        _count: { select: { goodsReceipts: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getVillagePerformance(tenantId: string) {
    const villages = await prisma.village.findMany({
      where: { farmers: { some: { fpo: { tenantId } } } }, // Only villages belonging to tenant's FPOs
      include: {
        farmers: {
          where: { fpo: { tenantId } },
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

export const dashboardService = new DashboardService();
export default dashboardService;
