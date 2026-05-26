import express from "express";
import prisma from "../../prisma.js";
import jwt from "jsonwebtoken";

const router = express.Router();

import multer from "multer";
import path from "path";

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const upload = multer({ storage });

router.post("/register", upload.single("avatar"), async (req, res) => {
  try {
    const { email, password, name, address, telephone } = req.body;

    const errors = {};
    if (!email) errors.email = "Email is required";
    if (!password) errors.password = "Password is required";
    if (!name) errors.name = "Name is required";

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: "Validation failed", errors });
    }

    const user = await prisma.user.create({
      data: {
        email,
        password,
        name,
        address,
        telephone,
        avatarUrl: req.file ? req.file.filename : null,
        role: "user",
      },
    });

    res.json({ message: "Register success", data: user });
  } catch (error) {
    console.error(error);
    if (error.code === "P2002") {
      const field = error.meta?.target?.[0] || "field";
      return res.status(400).json({ message: `User with this ${field} already exists` });
    }
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    if (user.password !== password) {
      return res.status(401).json({
        message: "Invalid password",
      });
    }

    // 🔥 Tạo token
    const token = jwt.sign(
      {
        userId: user.id,
        role: user.role || "user", // nhớ có field role trong DB
      },
      process.env.JWT_SECRET || "secret",
      {
        expiresIn: "1d",
      }
    );

    // ❗ không trả password về
    const { password: _, ...userWithoutPassword } = user;
res.cookie("token", token, {
  httpOnly: true,     // 🔒 chống XSS
  secure: false,      // true nếu dùng HTTPS
  sameSite: "lax",    // chống CSRF cơ bản
  maxAge: 24 * 60 * 60 * 1000, // 1 ngày
});

res.json({
  message: "Login success",
  user: userWithoutPassword,
});
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Internal server error",
    });
  }
});
router.post("/logout", (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: "lax",
    secure: false, // true nếu HTTPS
  });

  res.json({
    message: "Logout success",
  });
});
export default router;