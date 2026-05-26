import app from "./app.js";
import { createServer } from "http";
import { Server } from "socket.io";
import prisma from "./prisma.js";

const PORT = 3001;
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    credentials: true,
  },
});

app.set("io", io);

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);
  
  socket.on("join_chat", (userId) => {
    socket.join(`chat_${userId}`);
    console.log(`User ${userId} joined their chat room`);
  });

  socket.on("send_message", async (data) => {
    try {
      const { senderId, receiverId, content, imageUrl } = data;
      
      const newMessage = await prisma.chatMessage.create({
        data: { senderId, receiverId, content, imageUrl },
        include: { sender: { select: { name: true, role: true } } }
      });
      
      io.to(`chat_${senderId}`).emit("receive_message", newMessage);
      io.to(`chat_${receiverId}`).emit("receive_message", newMessage);
      
      io.emit("admin_new_message", { senderId });
    } catch (error) {
      console.error("Chat error:", error);
    }
  });

  socket.on("error", (err) => {
    console.error("Socket error:", err);
  });
});

httpServer.listen(PORT, () => {
  console.log("Server running with Socket.io on port " + PORT);
});