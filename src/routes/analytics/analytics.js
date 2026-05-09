import express from "express";
import prisma from "../../prisma.js";
import ExcelJS from "exceljs";
const router = express.Router();
router.post("/analytics/view", async (req, res) => {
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

router.get("/analytics/view", async (req, res) => {
  const record = await prisma.analytics.findFirst();

  res.json({
    totalViews: record?.totalViews || 0,
  });
});


router.get("/analytics/export", async (req, res) => {
  try {
    const { month } = req.query;

    if (!month) {
      return res.status(400).json({ message: "Month is required" });
    }

    // 👉 lấy dữ liệu (bạn có thể thay bằng query thật)
    const totalRevenue = await prisma.order.aggregate({
      _sum: { totalPrice: true },
    });

    const totalUsers = await prisma.user.count({
      where: { role: "user" },
    });

    const totalProducts = await prisma.product.count();

    const totalViews = await prisma.analytics.findFirst();

    // 👉 tạo file excel
    const workbook = new ExcelJS.Workbook();
const worksheet = workbook.addWorksheet("Bao cao");

// 👉 Tiêu đề lớn
worksheet.mergeCells("A1:B1");
worksheet.getCell("A1").value = `BÁO CÁO TỔNG HỢP THÁNG ${month}`;
worksheet.getCell("A1").font = { size: 16, bold: true };
worksheet.getCell("A1").alignment = { horizontal: "center" };

// 👉 Header
worksheet.addRow([]);
worksheet.addRow(["Chỉ số", "Giá trị"]);

const headerRow = worksheet.getRow(3);
headerRow.font = { bold: true };

// 👉 Data
worksheet.addRows([
  ["Tổng doanh thu (USD)", totalRevenue._sum.totalPrice || 0],
  ["Số khách hàng", totalUsers],
  ["Số sản phẩm", totalProducts],
  ["Lượt truy cập", totalViews?.totalViews || 0],
]);

// 👉 Format tiền

// 👉 Auto width
worksheet.columns = [
  { width: 30 },
  { width: 20 },
];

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