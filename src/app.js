import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth/auth.js";
import userRoutes from "./routes/users/user.js";
import productRoutes from "./routes/product/product.js";
import cartRoutes from "./routes/cart/cart.js";
import orderRoutes from "./routes/order/order.js";
import paymentRoutes from "./routes/payment/payment.js";
import searchRoutes from "./routes/search/search.js";
import reviewRoutes from "./routes/review/review.js";
import analyticsRoutes from "./routes/analytics/analytics.js";
const app = express();


app.use(
  cors({
    origin: "http://localhost:3000", // frontend của bạn
    credentials: true, // cho phép gửi cookie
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
app.use("/search", searchRoutes);
app.use("/reviews", reviewRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/uploads", express.static("uploads"));
export default app;