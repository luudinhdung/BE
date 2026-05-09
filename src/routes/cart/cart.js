import express from "express";
const router = express.Router();
import prisma from "../../prisma.js";
import authMiddleware from "../middleware/middleware.js";
// áp dụng auth cho toàn bộ cart
router.use(authMiddleware);

//
// 🛒 GET CART
//
router.get("/",authMiddleware, async (req, res) => {
  try {
      const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId,
      },
    });
    
    let cart = await prisma.cart.findUnique({
      where: { userId: user.id },
      include: {
        items: {
          include: {
            product: true,
          },
        },
      },
    });
    
    res.json(cart);
  } catch (err) {
    
    res.status(500).json({ message: err.message });
  }
});

//
// ➕ ADD TO CART
//
router.post("/add",authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId,
      },
    });
    const userId = user.id;
    console.log(userId);
    
    const { productId, quantity } = req.body;
    console.log(productId,quantity);
    
    if (!productId || quantity <= 0) {
      return res.status(400).json({ message: "Invalid data" });
    }

    // check product tồn tại
    const product = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    // check stock
    if (product.stock < quantity) {
      return res.status(400).json({ message: "Out of stock" });
    }

    // lấy hoặc tạo cart
    let cart = await prisma.cart.findUnique({ where: { userId } });

    if (!cart) {
      cart = await prisma.cart.create({ data: { userId } });
    }

    // check item đã tồn tại chưa
    const existingItem = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId,
      },
    });

    let item;

    if (existingItem) {
      item = await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: {
          quantity: existingItem.quantity + quantity,
        },
      });
    } else {
      item = await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity,
        },
      });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

//
// 🔄 UPDATE QUANTITY
//
router.put("/update", async (req, res) => {
  try {
    const { itemId, quantity } = req.body;

    if (quantity <= 0) {
      return res.status(400).json({ message: "Invalid quantity" });
    }

    const item = await prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity },
    });

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

//
// ❌ REMOVE ITEM
//
router.delete("/remove/:id", async (req, res) => {
  try {
    const id = Number(req.params.id); // 🔥 FIX

    await prisma.cartItem.delete({
      where: { id },
    });

    res.json({ message: "Đã xóa sản phẩm khỏi giỏ hàng" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});
//
// 🧹 CLEAR CART
//
router.delete("/clear", async (req, res) => {
  try {
     const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId,
      },
    });

    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
    });

    if (!cart) {
      return res.json({ message: "Cart empty" });
    }

    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id },
    });

    res.json({ message: "Cart cleared" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;