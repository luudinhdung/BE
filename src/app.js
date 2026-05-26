import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

dotenv.config();

import authRoutes from "./routes/auth/auth.js";
import userRoutes from "./routes/users/user.js";
import productRoutes from "./routes/product/product.js";
import cartRoutes from "./routes/cart/cart.js";
import orderRoutes from "./routes/order/order.js";
import paymentRoutes from "./routes/payment/payment.js";
import voucherRoutes from "./routes/voucher/voucher.js";
import searchRoutes from "./routes/search/search.js";
import reviewRoutes from "./routes/review/review.js";
import analyticsRoutes from "./routes/analytics/analytics.js";
import chatRoutes from "./routes/chat/chat.js";
import notificationRoutes from "./routes/notification.js";
const app = express();

const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
app.use(
  cors({
    origin: frontendUrl,
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());
app.use("/auth", authRoutes);
app.use("/users", userRoutes);
app.use("/products", productRoutes);
app.use("/cart", cartRoutes);
app.use("/orders", orderRoutes);
app.use("/payments", paymentRoutes);
app.use("/vouchers", voucherRoutes);
app.use("/search", searchRoutes);
app.use("/reviews", reviewRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/chat", chatRoutes);
app.use("/notifications", notificationRoutes);
app.use("/uploads", express.static("uploads"));
export default app;
