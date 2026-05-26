import express from "express";
import prisma from "../../prisma.js";
import authMiddleware from "../middleware/middleware.js";
import multer from "multer";
import path from "path";

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    cb(null, `chat-${Date.now()}-${file.originalname || "image.png"}`);
  },
});

const upload = multer({ storage });

router.use(authMiddleware);

// ✅ Upload ảnh trong chat
router.post("/upload", upload.array("images", 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) return res.status(400).json({ message: "No files uploaded" });
    const imageUrls = req.files.map(file => file.filename);
    res.json({ imageUrls });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ✅ Lấy lịch sử chat
router.get("/:otherUserId", async (req, res) => {
  try {
    const userId = req.user.userId;
    const otherUserId = Number(req.params.otherUserId);

    const messages = await prisma.chatMessage.findMany({
      where: {
        OR: [
          { senderId: userId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: userId },
        ],
      },
      orderBy: { createdAt: "asc" },
      include: { 
        sender: { select: { id: true, name: true, role: true } } 
      }
    });

    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ✅ Lấy danh sách contact của Admin
router.get("/admin/contacts", async (req, res) => {
    try {
        if (req.user.role !== "admin") return res.status(403).json({ message: "Access denied" });
        const adminId = req.user.userId;

        const messages = await prisma.chatMessage.findMany({
            where: {
                OR: [
                    { receiverId: adminId },
                    { senderId: adminId }
                ]
            },
            include: {
                sender: { select: { id: true, name: true, email: true, avatarUrl: true, role: true } },
                receiver: { select: { id: true, name: true, email: true, avatarUrl: true, role: true } }
            },
            orderBy: { createdAt: "desc" }
        });

        const contactsMap = new Map();
        messages.forEach(msg => {
            const otherUser = msg.senderId === adminId ? msg.receiver : msg.sender;
            
            if (otherUser && otherUser.id !== adminId && !contactsMap.has(otherUser.id)) {
                contactsMap.set(otherUser.id, {
                    id: otherUser.id,
                    name: otherUser.name,
                    email: otherUser.email,
                    avatarUrl: otherUser.avatarUrl,
                    lastMessage: msg.imageUrl && msg.imageUrl.length > 0 ? `[${msg.imageUrl.length} Ảnh]` : msg.content,
                    lastTime: msg.createdAt
                });
            }
        });

        res.json(Array.from(contactsMap.values()));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

export default router;
