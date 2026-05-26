import express from "express";
import prisma from "../../prisma.js";
import authMiddleware from "../middleware/middleware.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
      include: {
        items: {
          include: { product: true, variant: true },
        },
      },
    });
    res.json(cart);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/add", async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
    if (!user || !user.isActive) {
      return res.status(403).json({ message: "Tài khoản của bạn đã bị khóa một số chức năng, không thể thêm sản phẩm vào giỏ hàng." });
    }
    const userId = user.id;
    const productId = Number(req.body.productId);
    const quantity = Number(req.body.quantity);
    const variantId = req.body.variantId ? Number(req.body.variantId) : null;

    if (!productId || quantity <= 0) {
      return res.status(400).json({ message: "Invalid data" });
    }
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (product.sellerId === userId) {
      return res.status(400).json({ message: "Bạn không thể mua sản phẩm của chính mình" });
    }
    let selectedVariant = null;
    if (variantId) {
      selectedVariant = await prisma.productVariant.findUnique({ where: { id: Number(variantId) } });
      if (!selectedVariant) {
        return res.status(404).json({ message: "Variant not found" });
      }
      if (selectedVariant.stock < quantity) {
        return res.status(400).json({ message: "Out of stock" });
      }
    } else {
      if (product.stock < quantity) {
        return res.status(400).json({ message: "Out of stock" });
      }
    }
    let cart = await prisma.cart.findUnique({ where: { userId } });
    if (!cart) {
      cart = await prisma.cart.create({ data: { userId } });
    }
    const existingItem = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId,
        variantId: selectedVariant ? selectedVariant.id : null,
      },
    });
    let item;
    if (existingItem) {
      item = await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: existingItem.quantity + Number(quantity) },
      });
    } else {
      item = await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          variantId: selectedVariant ? selectedVariant.id : null,
          quantity: Number(quantity),
        },
      });
    }
    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put("/update", async (req, res) => {
  try {
    const { itemId, quantity } = req.body;
    if (quantity <= 0) {
      return res.status(400).json({ message: "Invalid quantity" });
    }
    const item = await prisma.cartItem.update({ where: { id: itemId }, data: { quantity } });
    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete("/remove/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    await prisma.cartItem.delete({ where: { id } });
    res.json({ message: "Đã xóa sản phẩm khỏi giỏ hàng" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

router.delete("/clear", async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
    const cart = await prisma.cart.findUnique({ where: { userId: user.id } });
    if (!cart) {
      return res.json({ message: "Cart empty" });
    }
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    res.json({ message: "Cart cleared" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
