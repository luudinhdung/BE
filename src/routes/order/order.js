import express from "express";
const router = express.Router();
import prisma from "../../prisma.js";
import authMiddleware from "../middleware/middleware.js";

// áp dụng auth cho toàn bộ route
router.use(authMiddleware);

//////////////////////////////////////
// 1. CHECKOUT (CREATE ORDER)
//////////////////////////////////////
router.post("/", async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId,
      },
    });
    
    const userId = user.id;
    const { address } = req.body;

    if (!address) {
      return res.status(400).json({
        message: "Address is required",
      });
    }

    // lấy cart items
    const cartItems = await prisma.cartItem.findMany({
      where: {
        cart: {
          userId: userId,
        },
      },
      include: {
        product: true,
      },
    });

    if (!cartItems.length) {
      return res.status(400).json({
        message: "Cart is empty",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      let total = 0;

      // tạo order
      const order = await tx.order.create({
        data: {
          userId,
          address,
          totalPrice: 0,
          status: "PAID", // giả lập thanh toán
        },
      });

      // xử lý từng cart item
      for (const item of cartItems) {
        if (!item.product) {
          throw new Error("Product not found");
        }

        if (item.quantity > item.product.stock) {
          throw new Error(
            `Product ${item.product.name} out of stock`
          );
        }

        const price = item.product.price;
        const costPrice = item.product.costPrice ?? 0; // ✅ FIX ở đây

        total += item.quantity * price;

        // tạo order item
        await tx.orderItem.create({
          data: {
            orderId: order.id,
            productId: item.productId,
            quantity: item.quantity,
            price: price,
            costPrice: costPrice, // ✅ THÊM DÒNG NÀY
          },
        });

        // trừ stock
        await tx.product.update({
          where: {
            id: item.productId,
          },
          data: {
            stock: {
              decrement: item.quantity,
            },
          },
        });
      }

      // update total price
      await tx.order.update({
        where: {
          id: order.id,
        },
        data: {
          totalPrice: total,
        },
      });

      // tạo payment giả lập
      await tx.payment.create({
        data: {
          orderId: order.id,
          method: "COD",
          status: "SUCCESS",
          paidAt: new Date(),
        },
      });

      // clear cart
      await tx.cartItem.deleteMany({
        where: {
          cart: {
            userId: userId,
          },
        },
      });

      return order;
    });

    return res.json({
      message: "Checkout thành công",
      order: result,
    });

  } catch (error) {
    console.error("ORDER ERROR:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
});

//////////////////////////////////////
// 2. USER - LẤY DANH SÁCH ORDER
//////////////////////////////////////
router.get("/", async (req, res) => {
  try {
    const userId = req.user.userId;

    const orders = await prisma.order.findMany({
      where: {
        userId,
        hiddenByUser: false,
      },
      include: {
        payment: true,
        items: {
          include: {
            product: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    }); 

    return res.json(orders);

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
});

router.get("/history", async (req, res) => {
  try {
    const userId = req.user.userId;
    const orders = await prisma.order.findMany({
      where: {
        userId,
        hiddenByUser: true,
      },
      include: {
        payment: true,
        items: {
          include: {
            product: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.json(orders);
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
});
//////////////////////////////////////
// 3. USER - CHI TIẾT ORDER
//////////////////////////////////////
router.get("/:id", async (req, res) => {
  try {
    const userId = req.user.userId;
    const orderId = Number(req.params.id);

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId,
      },
      include: {
        payment: true,
        items: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    return res.json(order);

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
});

//////////////////////////////////////
// 4. ADMIN - LẤY TẤT CẢ ORDER
//////////////////////////////////////
router.get("/admin/all", async (req, res) => {
  try {
    // check admin
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const orders = await prisma.order.findMany({
      include: {
        user: true,
        payment: true,
        items: {
          include: {
            product: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.json(orders);

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
});

//////////////////////////////////////
// 5. ADMIN - CHI TIẾT ORDER
//////////////////////////////////////
router.get("/admin/:id", async (req, res) => {
  console.log(req.user);
  try {
    // check admin
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const orderId = Number(req.params.id);

    const order = await prisma.order.findUnique({
      where: {
        id: orderId,
      },
      include: {
        user: true,
        payment: true,
        items: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    return res.json(order);

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
});

//////////////////////////////////////
// 6. ADMIN - UPDATE STATUS
//////////////////////////////////////
router.patch("/admin/:id/status", async (req, res) => {
  try {
    // check admin
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const orderId = Number(req.params.id);
    console.log(orderId);
    
    const { status } = req.body;

    const validStatus = [
      "PENDING",
      "PAID",
      "SHIPPED",
      "DELIVERED",
      "CANCELLED",
    ];

    if (!validStatus.includes(status)) {
      return res.status(400).json({
        message: "Invalid status",
      });
    }

    const order = await prisma.order.update({
      where: {
        id: orderId,
      },
      data: {
        status,
      },
    });

    return res.json({
      message: "Order status updated",
      order,
    });

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
});

router.put("/:id/confirm", authMiddleware, async (req, res) => {
  try {
    const orderId = Number(req.params.id);

    const order = await prisma.order.findUnique({
      where: {
        id: orderId,
      },
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    if (order.status !== "DELIVERED") {
      return res.status(400).json({
        message: "Order is not delivered yet",
      });
    }

    await prisma.order.update({
      where: {
        id: orderId,
      },
      data: {
        hiddenByUser: true,
      },
    });

    res.json({
      message: "Order confirmed",
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      message: "Server error",
    });
  }
});

export default router;