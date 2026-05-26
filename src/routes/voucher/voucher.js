import express from "express";
import prisma from "../../prisma.js";
import authMiddleware, { authorize } from "../middleware/middleware.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const vouchers = await prisma.voucher.findMany({
      where: { isActive: true, userId: null }, // Only global vouchers
      orderBy: { createdAt: "desc" },
    });
    res.json(vouchers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/me", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const vouchers = await prisma.voucher.findMany({
      where: { 
        OR: [
          { userId: userId },
          { userId: null }
        ],
        isActive: true 
      },
      orderBy: { createdAt: "desc" },
    });
    res.json(vouchers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/", authMiddleware, authorize("admin"), async (req, res) => {
  try {
    const { code, description, minAmount, discountPercent, maxDiscount, expiresAt, isActive } = req.body;
    if (!code || discountPercent === undefined) {
      return res.status(400).json({ message: "Code and discount percent are required" });
    }
    const voucher = await prisma.voucher.create({
      data: {
        code,
        description,
        minAmount: Number(minAmount) || 0,
        discountPercent: Number(discountPercent) || 0,
        maxDiscount: maxDiscount ? Number(maxDiscount) : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        isActive: isActive === false ? false : true,
      },
    });
    res.json(voucher);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
