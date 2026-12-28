import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import authRoutes from "./routes/auth";
import publicRoutes from "./routes/public";
import sellerRoutes from "./routes/seller";
import ordersRoutes from "./routes/orders";
import adminRoutes from "./routes/admin";

dotenv.config();
const app = express();

app.use(
  cors({
    origin: [process.env.CLIENT_URL || "http://localhost:3000"],
    credentials: true,
  })
);
app.use(express.json());

app.get("/", (_req, res) => {
  res.send("Bechedaw.com API Running");
});

app.use("/api/auth", authRoutes);
app.use("/api", publicRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/admin", adminRoutes);

const PORT = process.env.PORT || 5000;

if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => {
      console.log("MongoDB connected");
      app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    })
    .catch((err) => console.error("DB Error:", err));
} else {
  app.listen(PORT, () =>
    console.log(`Server running on port ${PORT} (No MONGODB_URI set yet)`)
  );
}