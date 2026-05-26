import express from "express";
import prisma from "../../prisma.js";
import jwt from "jsonwebtoken";
import authMiddleware from "../middleware/middleware.js";
import multer from "multer";
import path from "path";

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    let ext = path.extname(file.originalname).replace(".", "");
    
    if (file.mimetype.startsWith("image/")) {
      const mimeToExt = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/gif": "gif",
        "image/webp": "webp",
        "image/svg+xml": "svg",
        "image/avif": "avif",
      };
      const correctExt = mimeToExt[file.mimetype];
      if (correctExt) {
        ext = correctExt;
      }
    }
    
    cb(null, `${uniqueSuffix}.${ext}`);
  },
});

const upload = multer({ storage });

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

router.put("/me", authMiddleware, upload.single("avatar"), async (req, res) => {
  try {
    const { name, email, address, telephone } = req.body;
    const userId = req.user.userId;

    const data = { name, email, address, telephone };
    if (req.file) {
      data.avatarUrl = req.file.filename;
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data,
    });

    const { password, ...userWithoutPassword } = updatedUser;
    res.json(userWithoutPassword);
  } catch (error) {
    console.error(error);
    if (error.code === "P2002") {
      return res.status(400).json({ message: "Email hoặc số điện thoại đã tồn tại" });
    }
    res.status(500).json({ message: "Lỗi cập nhật hồ sơ" });
  }
});

router.get("/", async (req, res) => {
  const users = await prisma.user.findMany({
  });
  res.json(users);
});

router.get("/customers", async (req, res) => {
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

router.put("/:id/ban", async (req, res) => {
  const { id } = req.params;
  const { isActive, reason } = req.body;

  const user = await prisma.user.update({
    where: { id: Number(id) },
    data: { isActive },
  });

  try {
    if (!isActive) {
      const lockReason = reason || "Không có lý do cụ thể";
      await prisma.notification.create({
        data: {
          userId: Number(id),
          title: "Tài khoản bị khóa chức năng",
          message: `Tài khoản của bạn đã bị khóa một số chức năng bởi Quản trị viên. Lý do: ${lockReason}. Bạn vẫn có thể đăng nhập nhưng không thể thêm sản phẩm vào giỏ hàng, đặt mua hàng hay viết đánh giá sản phẩm.`,
        }
      });
    } else {
      await prisma.notification.create({
        data: {
          userId: Number(id),
          title: "Tài khoản đã được mở khóa",
          message: `Tài khoản của bạn đã được mở khóa trở lại. Mọi chức năng mua sắm và đánh giá đã hoạt động bình thường.`,
        }
      });
    }
  } catch (err) {
    console.error("Error creating ban/unban notification:", err);
  }

  res.json(user);
});
export default router;