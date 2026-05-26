import express from "express";
import prisma from "../../prisma.js";
import authMiddleware, { authorize } from "../middleware/middleware.js";
const router = express.Router();

router.post("/",authMiddleware, async (req, res) => {
  try {
    const { productId, rating, comment } = req.body;

    const userId = req.user.userId;
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
    });
    
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    if (!user.isActive) {
      return res.status(403).json({ message: "Tài khoản của bạn đã bị khóa một số chức năng, không thể thực hiện đánh giá sản phẩm." });
    }
    
    // check đã review chưa
    const existing = await prisma.review.findUnique({
      where: {
        userId_productId: {
          userId,
          productId,
        },
      },
    });

    if (existing) {
      return res.status(400).json({ message: "Bạn đã đánh giá rồi" });
    }

    const review = await prisma.review.create({
      data: {
        userId,
        productId,
        rating,
        comment,
      },
    });

    res.json(review);
  } catch (err) {
    res.status(500).json({ message: "Lỗi server" });
  }
});

router.get("/product/:id", async (req, res) => {
  const productId = Number(req.params.id);

  const reviews = await prisma.review.findMany({
    where: {
      productId,
      isDeleted: false,
      isApproved: true,
    },
    include: {
      user: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.json(reviews);
});

// Admin routes
router.get("/admin/all", authMiddleware, authorize("admin"), async (req, res) => {
  try {
    const reviews = await prisma.review.findMany({
      include: {
        user: true,
        product: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
    res.json(reviews);
  } catch (err) {
    res.status(500).json({ message: "Lỗi server" });
  }
});

router.patch("/admin/:id", authMiddleware, authorize("admin"), async (req, res) => {
  try {
    const { isApproved, isDeleted } = req.body;
    const reviewId = Number(req.params.id);

    // Xóa vĩnh viễn nếu isDeleted === true (Hoặc có thể chỉ đánh dấu isDeleted trong CSDL)
    if (isDeleted) {
      await prisma.review.delete({
        where: { id: reviewId }
      });
      return res.json({ message: "Đã xóa đánh giá" });
    }

    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: { isApproved },
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: "Lỗi server" });
  }
});

export default router;