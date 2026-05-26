import express from "express";
const router = express.Router();
import prisma from "../../prisma.js";

router.get("/", async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.json({ data: [] });
    }

    const products = await prisma.product.findMany({
      where: {
        name: {
          contains: q,
          mode: "insensitive",
        },
        isActive: true,
      },
      take: 20,
    });

    res.json({ data: products });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Search failed" });
  }
});

export default router;