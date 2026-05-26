import express from "express";
import prisma from "../../prisma.js";
import authMiddleware, { authorize } from "../middleware/middleware.js";
import multer from "multer";

const router = express.Router();
function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

function parseVariants(variantsInput) {
  if (!variantsInput) return [];
  let variants = variantsInput;
  if (typeof variantsInput === "string") {
    try {
      variants = JSON.parse(variantsInput);
    } catch (err) {
      return [];
    }
  }
  if (!Array.isArray(variants)) return [];
  return variants
    .map((variant) => {
      const stock = Number(variant.stock || 0);
      const price = variant.price ? Number(variant.price) : undefined;
      return {
        sku: variant.sku || undefined,
        size: variant.size || undefined,
        color: variant.color || undefined,
        stock: Number.isNaN(stock) ? 0 : stock,
        price: Number.isNaN(price) ? undefined : price,
      };
    })
    .filter((variant) => variant.size || variant.color || variant.price !== undefined);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    let ext = file.originalname.split(".").pop();
    
    // Fix for files with wrong extensions (like .html) but are actually images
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
      if (correctExt && !file.originalname.toLowerCase().endsWith("." + correctExt)) {
        ext = correctExt;
      }
    }
    
    cb(null, `${uniqueSuffix}.${ext}`);
  },
});
const upload = multer({ storage });

router.get("/", async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true, status: "APPROVED" },
      include: { variants: true, collection: true, categoryRel: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
});

router.get("/admin/all", authMiddleware, authorize("admin"), async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      include: { variants: true, collection: true, seller: true, categoryRel: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(products);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/my-products", authMiddleware, async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { sellerId: req.user.userId },
      include: { variants: true, collection: true, categoryRel: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(products);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/filter", async (req, res) => {
  try {
    const { category, collectionId, featured, minPrice, maxPrice, size, color, categoryId, q } = req.query;
    const where = { status: "APPROVED", isActive: true };
    if (q) {
      where.OR = [
        { name: { contains: String(q), mode: "insensitive" } },
        { description: { contains: String(q), mode: "insensitive" } }
      ];
    }
    if (categoryId) {
      const cat = await prisma.category.findUnique({ where: { id: Number(categoryId) } });
      if (cat) {
        where.OR = [
          ...(where.OR || []),
          { categoryId: cat.id },
          { category: { equals: cat.name, mode: "insensitive" } }
        ];
      } else {
        where.categoryId = Number(categoryId);
      }
    }
    if (category) where.category = String(category);
    if (collectionId) where.collectionId = Number(collectionId);
    if (featured === "true") where.isFeatured = true;
    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price.gte = Number(minPrice);
      if (maxPrice) where.price.lte = Number(maxPrice);
    }
    if (size || color) {
      where.variants = {
        some: {
          ...(size ? { size: String(size) } : {}),
          ...(color ? { color: String(color) } : {}),
        },
      };
    }
    const products = await prisma.product.findMany({
      where,
      include: { variants: true, collection: true, categoryRel: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

router.patch("/admin/:id/approve", authMiddleware, authorize("admin"), async (req, res) => {
  try {
    const { status } = req.body;
    if (!["APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const productId = Number(req.params.id);
    const existingProduct = await prisma.product.findUnique({ where: { id: productId } });
    if (!existingProduct) return res.status(404).json({ message: "Product not found" });

    let updateData = { status };

    // If approved, check if we need to create a category
    if (status === "APPROVED" && existingProduct.category && !existingProduct.categoryId) {
      let category = await prisma.category.findFirst({
        where: { name: { equals: existingProduct.category, mode: "insensitive" } }
      });
      if (!category) {
        category = await prisma.category.create({
          data: { name: existingProduct.category }
        });
      }
      updateData.categoryId = category.id;
    }

    const product = await prisma.product.update({
      where: { id: productId },
      data: updateData
    });
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/categories", async (req, res) => {
  try {
    const categories = await prisma.category.findMany({ orderBy: { name: "asc" } });
    res.json(categories);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/categories", authMiddleware, authorize("admin"), async (req, res) => {
  try {
    const { name } = req.body;
    const category = await prisma.category.create({ data: { name } });
    res.json(category);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete("/categories/:id", authMiddleware, authorize("admin"), async (req, res) => {
  try {
    await prisma.category.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: "Deleted category" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post(
  "/",
  authMiddleware,
  upload.array("images", 5),
  async (req, res) => {
    try {
      const {
        name,
        description,
        costPrice,
        stock,
        category,
        categoryId,
        collectionId,
        isFeatured,
        imageUrl,
        variants: variantsInput,
      } = req.body;
      const parsedCostPrice = Number(costPrice);
      const parsedStock = Number(stock);
      const parsedCollectionId = collectionId ? Number(collectionId) : undefined;
      const parsedCategoryId = categoryId ? Number(categoryId) : undefined;
      const featured = isFeatured === "true" || isFeatured === true;
      
      if (!name || !parsedCostPrice || parsedCostPrice <= 0) {
        return res.status(400).json({ message: "Tên sản phẩm và giá hợp lệ là bắt buộc" });
      }

      const isAdmin = req.user.role === "admin";

      let finalCostPrice = parsedCostPrice;
      let finalPrice = parsedCostPrice;
      let platformProfit = 0;

      if (isAdmin) {
        const parsedPrice = Number(req.body.price);
        finalCostPrice = parsedCostPrice; // This is actually the cost price
        finalPrice = parsedPrice > 0 ? parsedPrice : parsedCostPrice;
        platformProfit = finalPrice - finalCostPrice;
      } else {
        finalPrice = parsedCostPrice; // Sellers input their desired selling price here
        platformProfit = finalPrice * 0.1; // 10% commission
        finalCostPrice = finalPrice - platformProfit;
      }
      
      let images = [];
      if (req.files && req.files.length > 0) {
        images = req.files.map((file) => file.filename);
      }
      if (imageUrl) {
        if (Array.isArray(imageUrl)) images = [...images, ...imageUrl];
        else images.push(imageUrl);
      }
      const variants = parseVariants(variantsInput);
      const totalStock = variants.length > 0 ? variants.reduce((sum, item) => sum + item.stock, 0) : parsedStock;
      
      const product = await prisma.product.create({
        data: {
          name,
          description,
          costPrice: finalCostPrice, 
          price: finalPrice,
          profit: platformProfit,
          stock: totalStock,
          category: category || null,
          categoryId: parsedCategoryId,
          collectionId: parsedCollectionId,
          isFeatured: isAdmin ? featured : false,
          imageUrl: images,
          sellerId: req.user.userId,
          status: isAdmin ? "APPROVED" : "PENDING",
          variants: {
            create: variants.map((variant) => ({
              size: variant.size,
              color: variant.color || "Default",
              stock: variant.stock,
              price: variant.price ?? productPrice,
              sku: variant.sku,
            })),
          },
        },
      });
      res.json({ message: isAdmin ? "Tạo sản phẩm thành công" : "Sản phẩm đã được gửi và đang chờ kiểm duyệt", product });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: error.message });
    }
  }
);

router.put(
  "/:id",
  authMiddleware,
  authorize("admin"),
  upload.array("images", 5),
  async (req, res) => {
    try {
      const { id } = req.params;
      const {
        name,
        description,
        costPrice,
        price,
        stock,
        category,
        collectionId,
        isFeatured,
        imageUrl,
        variants: variantsInput,
      } = req.body;
      const parsedCollectionId = collectionId ? Number(collectionId) : undefined;
      const featured = isFeatured === "true" || isFeatured === true;
      let images = [];
      if (req.files && req.files.length > 0) {
        images = req.files.map((file) => file.filename);
      }
      if (imageUrl) {
        const urls = Array.isArray(imageUrl) ? imageUrl : [imageUrl];
        const validUrls = urls.filter((url) => !url.startsWith("blob:"));
        images = [...images, ...validUrls];
      }
      const updateData = {
        name,
        description,
        costPrice: costPrice ? Number(costPrice) : undefined,
        price: price ? Number(price) : undefined,
        stock: stock ? Number(stock) : undefined,
        category,
        collectionId: parsedCollectionId,
        isFeatured: featured,
      };

      if (updateData.price !== undefined || updateData.costPrice !== undefined) {
        // Lấy dữ liệu cũ để tính profit nếu thiếu 1 trong 2
        const oldProduct = await prisma.product.findUnique({ where: { id: Number(id) } });
        const finalPrice = updateData.price ?? oldProduct.price;
        const finalCostPrice = updateData.costPrice ?? oldProduct.costPrice;
        updateData.profit = finalPrice - finalCostPrice;
      }
      if (images.length > 0) updateData.imageUrl = images;
      const product = await prisma.product.update({ where: { id: Number(id) }, data: updateData });
      const variants = parseVariants(variantsInput);
      if (variants.length > 0) {
        await prisma.productVariant.deleteMany({ where: { productId: Number(id) } });
        await prisma.productVariant.createMany({
          data: variants.map((variant) => ({
            productId: Number(id),
            size: variant.size,
            color: variant.color || "Default",
            stock: Number(variant.stock),
            price: Number(variant.price ?? product.price),
          })),
        });
      }
      res.json(product);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.product.delete({ where: { id: Number(id) } });
    res.json({ message: "Deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/featured", async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { isFeatured: true },
      include: { variants: true, collection: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/revenue", async (req, res) => {
  try {
    const orders = await prisma.order.findMany({ where: { status: "DELIVERED" }, include: { items: true } });
    let totalRevenue = 0;
    orders.forEach((order) => {
      order.items.forEach((item) => {
        totalRevenue += item.price * item.quantity;
      });
    });
    res.json({ totalRevenue });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (isNaN(Number(id))) {
       return res.status(400).json({ message: "Invalid ID" });
    }
    const product = await prisma.product.findUnique({
      where: { id: Number(id) },
      include: { variants: true, collection: true },
    });
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
