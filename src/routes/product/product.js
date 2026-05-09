import express from "express";
import prisma from "../../prisma.js";
import jwt from "jsonwebtoken";
import authMiddleware from "../middleware/middleware.js";
import { authorize } from "../middleware/middleware.js";
import multer from "multer";
import path from "path";
const router = express.Router();
const CATEGORY_MARGIN = {
  ao: 20,
  quan: 10,
  giay: 15,
  dep: 12,
  tui: 18,
  mu: 8,
};

const DEFAULT_MARGIN = 10;

function getSalePrice(costPrice, category) {
  const percent = CATEGORY_MARGIN[category] ?? DEFAULT_MARGIN;
  const price = Math.round(costPrice * (1 + percent / 100));
  const profit = price - costPrice;

  return { price, profit, percent };
}
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/"); // thư mục lưu ảnh
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

const upload = multer({ storage });
// ================= PRODUCT =================

// GET ALL PRODUCTS
router.get("/products", async (req, res) => {
  try {
    const products = await prisma.product.findMany();

    res.json(products);
  } catch (error) {
    res.status(500).json({ message: "Error fetching products" });
  }
});

// GET PRODUCT BY ID
router.get("/products/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const product = await prisma.product.findUnique({
      where: { id: Number(id) },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


router.get("/filter", async (req, res) => {
  try {
    const { category } = req.query;

    const products = await prisma.product.findMany({
      where: category
        ? {
            category: category, // filter theo category
          }
        : {},
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});




// CREATE PRODUCT
router.post(
  "/products",
  authMiddleware,
  authorize("admin"),
  upload.array("images", 5),
  async (req, res) => {
    try {
      const { name, description, costPrice, stock, category, imageUrl } = req.body;

      const parsedCostPrice = Number(costPrice);
      const parsedStock = Number(stock);

      // validate
      if (!name || !category || !parsedCostPrice || parsedCostPrice <= 0) {
        return res.status(400).json({
          message: "Tên sản phẩm, danh mục và giá nhập hợp lệ là bắt buộc",
        });
      }

      if (Number.isNaN(parsedCostPrice) || Number.isNaN(parsedStock)) {
        return res.status(400).json({
          message: "Giá nhập hoặc kho không hợp lệ",
        });
      }

      if (!(category in CATEGORY_MARGIN)) {
        return res.status(400).json({
          message: "Danh mục không hợp lệ",
        });
      }

      // tính giá
      const { price, profit, percent } = getSalePrice(parsedCostPrice, category);

      let images = [];

      // upload file
      if (req.files && req.files.length > 0) {
        const uploaded = req.files.map((file) => file.filename);
        images = [...images, ...uploaded];
      }

      // nhập link
      if (imageUrl) {
        if (Array.isArray(imageUrl)) {
          images = [...images, ...imageUrl];
        } else {
          images.push(imageUrl);
        }
      }

      const product = await prisma.product.create({
        data: {
          name,
          description,
          costPrice: parsedCostPrice,
          price,
          profit,
          stock: parsedStock,
          category,
          imageUrl: images,
        },
      });

      res.json({
        message: "Tạo sản phẩm thành công",
        markupPercent: percent,
        product,
      });
    } catch (error) {
      res.status(500).json({
        message: error.message,
      });
    }
  }
);



// UPDATE PRODUCT
router.put(
  "/products/:id",
  authMiddleware,
  authorize("admin"),
  upload.array("images", 5), // 👈 THÊM DÒNG NÀY
  async (req, res) => {
    try {
      const { id } = req.params;
      const { name, description, price, stock, category, imageUrl } = req.body;

 

let images = [];

      // ✅ 1. Nếu upload file mới
     if (req.files && req.files.length > 0) {
  const uploaded = req.files.map(file => file.filename);
  images = [...images, ...uploaded];
}

// 2. Link ảnh (loại blob)
if (imageUrl) {
  const urls = Array.isArray(imageUrl) ? imageUrl : [imageUrl];

  const validUrls = urls.filter(url => !url.startsWith("blob:"));

  images = [...images, ...validUrls];
}
      const product = await prisma.product.update({
        where: { id: Number(id) },
        data: {
          name,
          description,
          price: Number(price),
          stock: Number(stock),
          category,
          imageUrl: images, // 👈 cập nhật lại ảnh
        },
      });

      res.json(product);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// DELETE PRODUCT
router.delete("/products/:id", async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.product.delete({
      where: { id: Number(id) },
    });

    res.json({ message: "Deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


router.get("/revenue", async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: {
        status: "DELIVERED", // ✅ chỉ tính đơn hoàn thành
      },
      include: {
        items: true,
      },
    });

    let totalRevenue = 0;

    orders.forEach(order => {
      order.items.forEach(item => {
        totalRevenue += item.price * item.quantity;
      });
    });

    res.json({ totalRevenue });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


export default router;