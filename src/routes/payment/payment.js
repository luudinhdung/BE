import express from "express";
const router = express.Router();
import prisma from "../../prisma.js";
import authMiddleware from "../middleware/middleware.js";

// áp dụng auth
router.use(authMiddleware);

//////////////////////////////////////
// 1. LẤY PAYMENT THEO ORDER
//////////////////////////////////////
router.get("/:orderId", async (req, res) => {
  try {
    const orderId = Number(req.params.orderId);

    const payment = await prisma.payment.findUnique({
      where: { orderId },
      include: {
        order: true,
      },
    });

    if (!payment) {
      return res.status(404).json({ message: "Payment not found" });
    }

    res.json(payment);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

//////////////////////////////////////
// 2. FAKE THANH TOÁN
//////////////////////////////////////
router.post("/:orderId/pay", async (req, res) => {
  try {
    const orderId = Number(req.params.orderId);

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { orderId },
        include: { order: true },
      });

      if (!payment) {
        throw new Error("Payment not found");
      }

      // ❌ tránh thanh toán lại
      if (payment.status === "SUCCESS") {
        throw new Error("Order already paid");
      }

      // ❌ chỉ cho thanh toán khi order đang PENDING
      if (payment.order.status !== "PENDING") {
        throw new Error("Order is not in PENDING state");
      }

      // 1. update payment
      await tx.payment.update({
        where: { orderId },
        data: {
          status: "SUCCESS",
          paidAt: new Date(),
        },
      });

      // 2. update order
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: "PAID",
        },
      });

      return updatedOrder;
    });

    res.json({
      message: "Payment success",
      order: result,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

//////////////////////////////////////
// 3. GIẢ LẬP THANH TOÁN THẤT BẠI
//////////////////////////////////////
router.post("/:orderId/fail", async (req, res) => {
  try {
    const orderId = Number(req.params.orderId);

    const payment = await prisma.payment.update({
      where: { orderId },
      data: {
        status: "FAILED",
      },
    });

    res.json({
      message: "Payment failed",
      payment,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

//////////////////////////////////////
// 4. (OPTIONAL) WEBHOOK MOCK
//////////////////////////////////////
// sau này dùng cho VNPay / MoMo
router.post("/webhook", async (req, res) => {
  try {
    const { orderId, status } = req.body;

    if (!orderId) {
      return res.status(400).json({ message: "Missing orderId" });
    }

    if (status === "SUCCESS") {
      await prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { orderId },
          data: {
            status: "SUCCESS",
            paidAt: new Date(),
          },
        });

        await tx.order.update({
          where: { id: orderId },
          data: { status: "PAID" },
        });
      });
    }

    res.json({ message: "Webhook processed" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;