import express from "express";
import prisma from "../../prisma.js";
import jwt from "jsonwebtoken";
import authMiddleware from "../middleware/middleware.js";

const router = express.Router();

router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId,
      },
    });
    const { password, ...userWithoutPassword } = user;

    res.json(userWithoutPassword);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/users", async (req, res) => {
  const users = await prisma.user.findMany({
  });
  res.json(users);
});

router.get("/users/customers", async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: {
        role: "user", // ✅ chỉ lấy user
      },
    });

    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

router.put("/users/:id/ban", async (req, res) => {
  const { id } = req.params;
  const { isActive } = req.body;

  const user = await prisma.user.update({
    where: { id: Number(id) },
    data: { isActive },
  });

  res.json(user);
});
export default router;