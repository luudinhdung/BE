import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function checkRevenue() {
  try {
    const allOrders = await prisma.order.findMany({
      select: { id: true, totalPrice: true, status: true }
    });
    
    const total = allOrders.reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);
    const nonCancelled = allOrders
      .filter(o => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);
      
    console.log("All Orders Total:", total);
    console.log("Non-Cancelled Total:", nonCancelled);
    console.log("Order Counts:", allOrders.length);
    
    // Group by status
    const byStatus = allOrders.reduce((acc, o) => {
      acc[o.status] = (acc[o.status] || 0) + (Number(o.totalPrice) || 0);
      return acc;
    }, {});
    console.log("Revenue by status:", byStatus);

    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
}

checkRevenue();
