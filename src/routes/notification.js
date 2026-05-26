import express from "express";
import prisma from "../prisma.js";
import authMiddleware from "./middleware/middleware.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.userId },
      orderBy: { createdAt: "desc" },
    });
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch("/:id/read", async (req, res) => {
  try {
    const notification = await prisma.notification.update({
      where: { id: Number(req.params.id), userId: req.user.userId },
      data: { isRead: true },
    });
    res.json(notification);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch("/read-all", async (req, res) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.userId, isRead: false },
      data: { isRead: true },
    });
    res.json({ message: "All marked as read" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
