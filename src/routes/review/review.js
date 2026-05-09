import express from "express";
import prisma from "../../prisma.js";
import jwt from "jsonwebtoken";
import e from "express";
import authMiddleware from "../middleware/middleware.js";
const router = express.Router();

router.post("/",authMiddleware, async (req, res) => {
  try {
    const { productId, rating, comment } = req.body;

   const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId,
      },
    });
    const userId = user.id;
    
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
export default router;