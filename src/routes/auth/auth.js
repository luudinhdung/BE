import express from "express";
import prisma from "../../prisma.js";
import jwt from "jsonwebtoken";

const router = express.Router();

router.post("/register", async (req, res) => {
  try {
    const { email, password, name, address, telephone, avatarUrl } = req.body;

    const errors = {};

    // validate từng field
    if (!email) {
      errors.email = "Email is required";
    }

    if (!password) {
      errors.password = "Password is required";
    }

    if (!name) {
      errors.name = "Name is required";
    }

    // (optional) validate thêm
    if (email && !email.includes("@")) {
      errors.email = "Email is invalid";
    }

    if (password && password.length < 6) {
      errors.password = "Password must be at least 6 characters";
    }

    // nếu có lỗi thì return luôn
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: "Validation failed",
        errors, // 👈 trả chi tiết từng field
      });
    }

    const user = await prisma.user.create({
      data: {
        email,
        password,
        name,
        address,
        telephone,
        avatarUrl,
        role: "user",
      },
    });

    res.json({
      message: "Register success",
      data: user,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Internal server error",
    });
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