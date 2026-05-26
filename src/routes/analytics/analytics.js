import express from "express";
import prisma from "../../prisma.js";
import ExcelJS from "exceljs";
const router = express.Router();
router.post("/view", async (req, res) => {
  try {
    let record = await prisma.analytics.findFirst();

    if (!record) {
      record = await prisma.analytics.create({
        data: { totalViews: 1 },
      });
    } else {
      record = await prisma.analytics.update({
        where: { id: record.id },
        data: {
          totalViews: {
            increment: 1,
          },
        },
      });
    }

    res.json(record);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error" });
  }
});

router.get("/summary", async (req, res) => {
  try {
    const parseDateRange = (startStr, endStr) => {
      let start, end;
      if (startStr && endStr) {
        start = new Date(startStr);
        end = new Date(endStr);
      } else {
        end = new Date();
        start = new Date();
        start.setDate(end.getDate() - 6);
      }
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      const diffDays = Math.ceil(Math.abs(end - start) / (1000 * 60 * 60 * 24));
      return { start, end, diffDays: diffDays === 0 ? 1 : diffDays }; // ensure at least 1 day
    };

    const globalDates = parseDateRange(req.query.globalStart, req.query.globalEnd);
    const revenueDates = parseDateRange(req.query.revenueStart, req.query.revenueEnd);
    const statusDates = parseDateRange(req.query.statusStart, req.query.statusEnd);
    const categoryDates = parseDateRange(req.query.categoryStart, req.query.categoryEnd);
    const usersDates = parseDateRange(req.query.usersStart, req.query.usersEnd);
    const productsDates = parseDateRange(req.query.productsStart, req.query.productsEnd);

    // 1. Global Stats
    const globalOrders = await prisma.order.findMany({
      where: { createdAt: { gte: globalDates.start, lte: globalDates.end } },
      include: { payment: true },
    });
    const isRevenue = (order) => {
      const method = order.payment?.method || "COD";
      if (method === "VNPAY") {
        return ["PAID", "SHIPPED", "DELIVERED"].includes(order.status);
      }
      return order.status === "DELIVERED";
    };
    const totalRevenueValue = globalOrders.reduce((sum, o) => isRevenue(o) ? sum + o.totalPrice : sum, 0);
    const totalOrders = globalOrders.length;
    const totalUsers = await prisma.user.count({ 
      where: { role: "user", createdAt: { gte: globalDates.start, lte: globalDates.end } } 
    });
    const views = await prisma.analytics.findFirst();

    // 2. Revenue Chart
    const revenueOrders = await prisma.order.findMany({
      where: { createdAt: { gte: revenueDates.start, lte: revenueDates.end } },
      include: { payment: true },
    });
    const revenueMap = {};
    for (let i = 0; i <= revenueDates.diffDays; i++) {
      const d = new Date(revenueDates.end); 
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      revenueMap[dateStr] = 0;
    }
    revenueOrders.forEach((o) => {
      const dateStr = o.createdAt.toISOString().split("T")[0];
      if (revenueMap[dateStr] !== undefined && isRevenue(o)) {
        revenueMap[dateStr] += o.totalPrice;
      }
    });
    const lineChartData = Object.keys(revenueMap).sort().map((date) => ({
      date: date.split("-").slice(1).reverse().join("/"),
      revenue: revenueMap[date],
    }));

    // 3. Status Pie Chart
    const statusCounts = await prisma.order.groupBy({
      by: ["status"],
      where: { createdAt: { gte: statusDates.start, lte: statusDates.end } },
      _count: { id: true },
    });
    const statusMap = { PENDING: "Chờ xử lý", PAID: "Đã thanh toán", SHIPPED: "Đang giao", DELIVERED: "Hoàn tất", CANCELLED: "Đã huỷ" };
    const pieChartData = statusCounts.map((item) => ({
      name: statusMap[item.status] || item.status,
      value: item._count.id,
    }));

    // 4. Category Pie Chart
    const categoryCounts = await prisma.product.groupBy({
      by: ["category"],
      where: { createdAt: { gte: categoryDates.start, lte: categoryDates.end } },
      _count: { id: true },
    });
    const categoryChartData = categoryCounts.map(item => ({
      name: item.category,
      value: item._count.id
    }));

    // 5. Users Growth Chart
    const userGrowth = await prisma.user.findMany({
      where: { createdAt: { gte: usersDates.start, lte: usersDates.end }, role: "user" },
      select: { createdAt: true }
    });
    const usersGrowthMap = {};
    for (let i = 0; i <= usersDates.diffDays; i++) {
      const d = new Date(usersDates.end); d.setDate(d.getDate() - i);
      usersGrowthMap[d.toISOString().split("T")[0]] = 0;
    }
    userGrowth.forEach(u => {
       const dateStr = u.createdAt.toISOString().split("T")[0];
       if (usersGrowthMap[dateStr] !== undefined) usersGrowthMap[dateStr]++;
    });
    const usersGrowthData = Object.keys(usersGrowthMap).sort().map(date => ({
      date: date.split("-").slice(1).reverse().join("/"),
      users: usersGrowthMap[date]
    }));

    // 6. Products Growth Chart
    const productGrowth = await prisma.product.findMany({
      where: { createdAt: { gte: productsDates.start, lte: productsDates.end } },
      select: { createdAt: true }
    });
    const productsGrowthMap = {};
    for (let i = 0; i <= productsDates.diffDays; i++) {
      const d = new Date(productsDates.end); d.setDate(d.getDate() - i);
      productsGrowthMap[d.toISOString().split("T")[0]] = 0;
    }
    productGrowth.forEach(p => {
       const dateStr = p.createdAt.toISOString().split("T")[0];
       if (productsGrowthMap[dateStr] !== undefined) productsGrowthMap[dateStr]++;
    });
    const productsGrowthData = Object.keys(productsGrowthMap).sort().map(date => ({
      date: date.split("-").slice(1).reverse().join("/"),
      products: productsGrowthMap[date]
    }));

    res.json({
      stats: {
        revenue: totalRevenueValue,
        orders: totalOrders,
        users: totalUsers,
        views: views?.totalViews || 0,
      },
      lineChartData,
      pieChartData,
      categoryChartData,
      usersGrowthData,
      productsGrowthData
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Lỗi summary" });
  }
});


router.get("/export", async (req, res) => {
  try {
    const { month } = req.query;

    if (!month) {
      return res.status(400).json({ message: "Month is required" });
    }

    const targetMonth = parseInt(month, 10);
    if (isNaN(targetMonth) || targetMonth < 1 || targetMonth > 12) {
      return res.status(400).json({ message: "Invalid month provided" });
    }
    
    const currentYear = new Date().getFullYear();
    const startDate = new Date(currentYear, targetMonth - 1, 1);
    const endDate = new Date(currentYear, targetMonth, 0, 23, 59, 59, 999);

    // 1. Dữ liệu đơn hàng trong tháng
    const ordersInMonth = await prisma.order.findMany({
      where: { createdAt: { gte: startDate, lte: endDate } },
      include: { items: true },
    });

    let revenueInMonth = 0;
    let profitInMonth = 0;
    let deliveredCount = 0;
    let cancelledCount = 0;
    let shippingFeeInMonth = 0;

    ordersInMonth.forEach(order => {
      if (order.status === "DELIVERED" || order.status === "PAID") {
        revenueInMonth += order.totalPrice;
        shippingFeeInMonth += order.shippingFee;
        order.items.forEach(item => {
          // Lợi nhuận = (Giá bán - Giá vốn) * số lượng
          profitInMonth += (item.price - item.costPrice) * item.quantity;
        });
      }
      if (order.status === "DELIVERED") deliveredCount++;
      if (order.status === "CANCELLED") cancelledCount++;
    });

    // 2. Dữ liệu người dùng
    const newUsers = await prisma.user.count({
      where: { role: "user", createdAt: { gte: startDate, lte: endDate } }
    });
    const totalUsers = await prisma.user.count({ where: { role: "user" } });

    // 3. Dữ liệu sản phẩm & Đánh giá
    const newProducts = await prisma.product.count({
      where: { createdAt: { gte: startDate, lte: endDate } }
    });
    const totalProducts = await prisma.product.count();
    const newReviews = await prisma.review.count({
      where: { createdAt: { gte: startDate, lte: endDate } }
    });

    // 4. Lượt truy cập
    const analytics = await prisma.analytics.findFirst();
    const totalViews = analytics?.totalViews || 0;

    // 👉 tạo file excel
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(`Thang ${month}`);

    // 👉 Tiêu đề lớn
    worksheet.mergeCells("A1:B1");
    worksheet.getCell("A1").value = `BÁO CÁO HOẠT ĐỘNG THÁNG ${month}/${currentYear}`;
    worksheet.getCell("A1").font = { size: 16, bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3B82F6" } };
    worksheet.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };
    worksheet.getRow(1).height = 30;

    worksheet.addRow([]);

    // Format Header của bảng
    const headerRow = worksheet.addRow(["Hạng mục / Chỉ số", "Giá trị ghi nhận"]);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2937" } };

    // Group 1: Tài chính
    worksheet.addRow(["TÀI CHÍNH", ""]).font = { bold: true, italic: true };
    worksheet.addRow(["Tổng doanh thu (VNĐ)", revenueInMonth]);
    worksheet.addRow(["Lợi nhuận gộp (VNĐ)", profitInMonth]);
    worksheet.addRow(["Tổng phí vận chuyển (VNĐ)", shippingFeeInMonth]);
    worksheet.addRow([]);

    // Group 2: Đơn hàng
    worksheet.addRow(["ĐƠN HÀNG", ""]).font = { bold: true, italic: true };
    worksheet.addRow(["Tổng đơn hàng phát sinh", ordersInMonth.length]);
    worksheet.addRow(["Đơn hàng giao thành công", deliveredCount]);
    worksheet.addRow(["Đơn hàng bị hủy", cancelledCount]);
    worksheet.addRow([]);

    // Group 3: Khách hàng & Tương tác
    worksheet.addRow(["KHÁCH HÀNG & TƯƠNG TÁC", ""]).font = { bold: true, italic: true };
    worksheet.addRow(["Khách hàng đăng ký mới", newUsers]);
    worksheet.addRow(["Lượt đánh giá sản phẩm mới", newReviews]);
    worksheet.addRow(["Tổng khách hàng trên hệ thống", totalUsers]);
    worksheet.addRow(["Tổng lượt truy cập website", totalViews]);
    worksheet.addRow([]);

    // Group 4: Sản phẩm
    worksheet.addRow(["SẢN PHẨM", ""]).font = { bold: true, italic: true };
    worksheet.addRow(["Sản phẩm đăng mới trong tháng", newProducts]);
    worksheet.addRow(["Tổng sản phẩm đang hoạt động", totalProducts]);

    // 👉 Format tiền & cột
    worksheet.columns = [
      { width: 40 },
      { width: 25 },
    ];

    // Định dạng số tiền (có dấu phẩy) cho các ô thuộc cột B
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 3) { // Bỏ qua tiêu đề
        const cellB = row.getCell(2);
        if (typeof cellB.value === "number") {
          cellB.numFmt = "#,##0";
        }
      }
    });

    // 👉 set header download
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=bao-cao-thang-${month}.xlsx`
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error export" });
  }
});

export default router;