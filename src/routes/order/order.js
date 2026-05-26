import express from "express";
import prisma from "../../prisma.js";
import authMiddleware from "../middleware/middleware.js";

const router = express.Router();
const FREE_SHIPPING_THRESHOLD = 2000000;
const SHIPPING_FEE = 30000;

function calculateShippingFee(subtotal) {
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
}

function isVoucherExpired(voucher) {
  return voucher.expiresAt && voucher.expiresAt < new Date();
}

// ✅ HELPER: Reward Voucher
async function rewardVoucherForOrder(order) {
  try {
    // Check if already rewarded (optional check, but good for safety)
    const existing = await prisma.voucher.findFirst({
      where: { description: { contains: `đơn hàng #${order.id}` } }
    });
    if (existing) return null;

    const orderPrice = Number(order.totalPrice || 0);
    let discountReward = 10;
    if (orderPrice > 5000000) discountReward = 20;
    else if (orderPrice > 2000000) discountReward = 15;

    const voucherCode = `THANKS-${Math.random().toString(36).substring(7).toUpperCase()}`;
    const voucher = await prisma.voucher.create({
      data: {
        code: voucherCode,
        userId: order.userId,
        description: `Voucher tri ân cho đơn hàng #${order.id}`,
        discountPercent: discountReward,
        minAmount: 100000,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      }
    });

    // Create a notification for the user
    await prisma.notification.create({
      data: {
        userId: order.userId,
        title: "Bạn nhận được Voucher mới! 🎁",
        message: `Cảm ơn bạn đã thanh toán đơn hàng #${order.id}. Tặng bạn voucher ${voucher.code} giảm ${voucher.discountPercent}% cho đơn hàng tiếp theo.`,
      }
    });

    return voucher;
  } catch (error) {
    console.error("Voucher reward error:", error);
    return null;
  }
}

// ✅ PUBLIC ROUTE FOR QR SCAN SIMULATION (Mobile phone hits this)
router.get("/simulate-pay/:id", async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: { include: { product: true } } }
    });

    if (!order) return res.status(404).send("<h1>Order not found</h1>");

    // Update Order & Payment Status
    await prisma.order.update({
      where: { id: orderId },
      data: { status: "PAID" }
    });

    await prisma.payment.updateMany({
      where: { orderId: orderId },
      data: { status: "SUCCESS", paidAt: new Date() }
    });

    // Notify Sellers
    for (const item of order.items) {
      if (item.product.sellerId) {
        await prisma.notification.create({
          data: {
            userId: item.product.sellerId,
            title: "Sản phẩm đã được thanh toán!",
            message: `Sản phẩm "${item.product.name}" trong đơn hàng #${orderId} đã được thanh toán qua QR Code.`,
          }
        });
      }
    }

    // Reward Voucher immediately for Online Payment
    await rewardVoucherForOrder(order);

    // Return a nice success page for the mobile phone
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f0fdf4; color: #166534; text-align: center; }
          .icon { font-size: 80px; margin-bottom: 20px; }
          h1 { margin: 0; font-size: 24px; }
          p { color: #15803d; font-weight: bold; margin-top: 10px; }
        </style>
      </head>
      <body>
        <div class="icon">✅</div>
        <h1>Thanh toán thành công!</h1>
        <p>Đơn hàng #${orderId} đã được ghi nhận.</p>
        <p style="font-size: 12px; opacity: 0.6; margin-top: 20px;">Bạn có thể đóng trình duyệt này.</p>
      </body>
      </html>
    `);
  } catch (error) {
    res.status(500).send("<h1>Internal Server Error</h1>");
  }
});

router.use(authMiddleware);

router.post("/", async (req, res) => {
  try {
    const userId = req.user.userId;
    
    // Check if user is active
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      return res.status(403).json({ message: "Tài khoản của bạn đã bị khóa một số chức năng, không thể thực hiện đặt hàng." });
    }

    const { address, paymentMethod = "COD", voucherCode } = req.body;
    if (!address || !address.trim()) {
      return res.status(400).json({ message: "Address is required" });
    }
    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: { items: { include: { product: true, variant: true } } },
    });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: "Cart is empty" });
    }
    let subtotal = 0;
    for (const item of cart.items) {
      const product = item.product;
      if (!product) {
        return res.status(400).json({ message: "Product not found in cart" });
      }
      const itemPrice = item.variant?.price ?? product.price;
      const itemStock = item.variant?.stock ?? product.stock;
      if (itemStock < item.quantity) {
        return res.status(400).json({ message: `Sản phẩm không đủ số lượng: ${product.name}` });
      }
      subtotal += itemPrice * item.quantity;
    }
    const shippingFee = calculateShippingFee(subtotal);
    let discount = 0;
    let validatedVoucherCode = null;
    if (voucherCode) {
      const voucher = await prisma.voucher.findUnique({ where: { code: String(voucherCode).trim() } });
      if (!voucher || !voucher.isActive || isVoucherExpired(voucher)) {
        return res.status(400).json({ message: "Voucher không hợp lệ hoặc đã hết hạn" });
      }
      // Check ownership: must be null (global) or match the user
      if (voucher.userId !== null && voucher.userId !== userId) {
        return res.status(400).json({ message: "Bạn không sở hữu voucher này" });
      }
      if (subtotal < voucher.minAmount) {
        return res.status(400).json({ message: `Voucher cần áp dụng cho đơn tối thiểu ${voucher.minAmount.toLocaleString()}` });
      }
      discount = (subtotal * voucher.discountPercent) / 100;
      if (voucher.maxDiscount && discount > voucher.maxDiscount) {
        discount = voucher.maxDiscount;
      }
      validatedVoucherCode = voucher.code;
    }
    const totalPrice = Math.max(0, subtotal + shippingFee - discount);
    const order = await prisma.$transaction(async (tx) => {
      const createdOrder = await tx.order.create({
        data: {
          userId,
          address,
          subtotal,
          shippingFee,
          discount,
          voucherCode: validatedVoucherCode,
          totalPrice,
          status: "PENDING",
        },
      });
      for (const item of cart.items) {
        const product = item.product;
        const variant = item.variant;
        const unitPrice = variant?.price ?? product.price;
        const costPrice = variant?.price ?? product.costPrice ?? 0;
        const commission = unitPrice * 0.1; // 10% commission
        const sellerEarnings = unitPrice - commission;

        await tx.orderItem.create({
          data: {
            orderId: createdOrder.id,
            productId: product.id,
            variantId: variant?.id,
            price: unitPrice,
            quantity: item.quantity,
            costPrice,
            commission,
            sellerEarnings,
          },
        });

        // Notify seller if already paid (VNPAY)
        if (paymentMethod === "VNPAY" && product.sellerId) {
          await tx.notification.create({
            data: {
              userId: product.sellerId,
              title: "Sản phẩm đã được bán!",
              message: `Chúc mừng! Sản phẩm "${product.name}" của bạn đã được thanh toán. Bạn kiếm được ₫${(sellerEarnings * item.quantity).toLocaleString()}.`,
            }
          });
        }

        if (variant) {
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stock: variant.stock - item.quantity },
          });
        }
        await tx.product.update({
          where: { id: product.id },
          data: { stock: product.stock - item.quantity },
        });
      }
      await tx.payment.create({
        data: {
          orderId: createdOrder.id,
          method: paymentMethod,
          status: paymentMethod === "VNPAY" ? "PENDING" : "SUCCESS",
          paidAt: paymentMethod === "VNPAY" ? null : new Date(),
        },
      });
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return createdOrder;
    });
    // ✅ Emit socket event
    const io = req.app.get("io");
    if (io) io.emit("new_order", { orderId: order.id });

    return res.json({ message: "Checkout thành công", order });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

router.get("/", async (req, res) => {
  try {
    const userId = req.user.userId;
    const orders = await prisma.order.findMany({
      where: { userId },
      include: { payment: true, items: { include: { product: true, variant: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(orders);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/history", async (req, res) => {
  try {
    const userId = req.user.userId;
    const orders = await prisma.order.findMany({
      where: { userId, hiddenByUser: true },
      include: { payment: true, items: { include: { product: true, variant: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(orders);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/admin/all", async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }
    const orders = await prisma.order.findMany({
      include: { user: true, payment: true, items: { include: { product: true, variant: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(orders);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/admin/:id", async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }
    const orderId = Number(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { user: true, payment: true, items: { include: { product: true, variant: true } } },
    });
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }
    return res.json(order);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.patch("/admin/:id/status", async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }
    const orderId = Number(req.params.id);
    const { status } = req.body;
    const validStatus = ["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"];
    if (!validStatus.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    const oldOrder = await prisma.order.findUnique({ where: { id: orderId } });
    const order = await prisma.order.update({ 
      where: { id: orderId }, 
      data: { status },
      include: { items: { include: { product: true, variant: true } } }
    });

    // Nếu chuyển sang CANCELLED, hoàn lại stock
    if (status === "CANCELLED" && oldOrder.status !== "CANCELLED") {
      for (const item of order.items) {
        if (item.variantId) {
          await prisma.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } }
          });
        }
        await prisma.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } }
        });
      }
    }

    // Notify sellers if status changes to DELIVERED (for COD) or PAID
    if (status === "DELIVERED" || status === "PAID") {
      const orderWithItems = await prisma.order.findUnique({
        where: { id: orderId },
        include: { items: { include: { product: true } } }
      });
      for (const item of orderWithItems.items) {
        if (item.product.sellerId) {
          await prisma.notification.create({
            data: {
              userId: item.product.sellerId,
              title: "Đơn hàng hoàn tất!",
              message: `Sản phẩm "${item.product.name}" của bạn đã được giao thành công. Số tiền ₫${(item.sellerEarnings * item.quantity).toLocaleString()} đã được ghi nhận vào doanh thu của bạn.`,
            }
          });
        }
      }
    }

    // ✅ Emit socket event
    const io = req.app.get("io");
    if (io) io.emit("order_updated", { orderId: order.id, status });

    return res.json({ message: "Order status updated", order });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// User xác nhận nhận hàng
router.put("/:id/confirm", async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const userId = req.user.userId;
    const order = await prisma.order.findFirst({ where: { id: orderId, userId }, include: { items: { include: { product: true } } } });
    if (!order) return res.status(404).json({ message: "Order not found" });

    await prisma.order.update({ where: { id: orderId }, data: { status: "DELIVERED" } });

    // Notify sellers
    for (const item of order.items) {
      if (item.product.sellerId) {
        await prisma.notification.create({
          data: {
            userId: item.product.sellerId,
            title: "Sản phẩm đã được giao!",
            message: `Khách hàng đã nhận được sản phẩm "${item.product.name}". Bạn kiếm được ₫${(item.sellerEarnings * item.quantity).toLocaleString()}.`,
          }
        });
      }
    }

    // Sync Payment status for COD
    await prisma.payment.updateMany({
      where: { orderId: orderId },
      data: { status: "SUCCESS" }
    });

    // Reward Voucher
    const voucher = await rewardVoucherForOrder(order);

    // ✅ Emit socket event
    const io = req.app.get("io");
    if (io) io.emit("order_updated", { orderId, status: "DELIVERED" });

    res.json({ 
      message: "Cập nhật thành công",
      reward: voucher ? { code: voucher.code, description: voucher.description } : null
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/:id/cancel", async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const userId = req.user.userId;
    const order = await prisma.order.findFirst({ 
      where: { id: orderId, userId },
      include: { items: true }
    });

    if (!order) {
      return res.status(404).json({ message: "Không tìm thấy đơn hàng" });
    }

    if (order.status !== "PENDING") {
      return res.status(400).json({ message: "Chỉ có thể hủy đơn hàng khi đang chờ xử lý" });
    }

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { status: "CANCELLED", hiddenByUser: true }
      });

      // Hoàn lại kho
      for (const item of order.items) {
        if (item.variantId) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } }
          });
        }
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } }
        });
      }
    });

    res.json({ message: "Hủy đơn hàng thành công" });
  } catch (err) {
    res.status(500).json({ message: "Lỗi hệ thống" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    if (isNaN(orderId)) {
       return res.status(400).json({ message: "Invalid ID" });
    }
    const userId = req.user.userId;
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      include: { payment: true, items: { include: { product: true, variant: true } } },
    });
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }
    return res.json(order);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

export default router;
