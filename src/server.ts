import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth";
import authRoutes from "./routes/auth";
import publicRoutes from "./routes/public";
import sellerRoutes from "./routes/seller";
import ordersRoutes from "./routes/orders";
import adminRoutes from "./routes/admin";

const app = express();

// Allowed origins (Local + Live Client, trailing slash থাকলে কেটে নেবে)
const allowedOrigins = [
  "http://localhost:3000",
  process.env.CLIENT_URL?.replace(/\/+$/, ""),
].filter(Boolean) as string[];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Postman/Server-to-server রিকোয়েস্টে origin থাকে না
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// Better Auth রাউটগুলো অবশ্যই express.json()-এর আগে বসাতে হবে
const betterAuthHandler = toNodeHandler(auth);
app.all("/api/auth/sign-in/*splat", betterAuthHandler);
app.all("/api/auth/callback/*splat", betterAuthHandler);
app.all("/api/auth/get-session", betterAuthHandler);
app.all("/api/auth/sign-out", betterAuthHandler);

app.use(express.json());

let isConnected = false;
async function connectDB() {
  if (isConnected || !process.env.MONGODB_URI) return;
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    isConnected = true;
    console.log("MongoDB connected");
  } catch (err) {
    console.error("DB Error:", err);
  }
}

// প্রতিটি API রিকোয়েস্টের আগে DB কানেক্ট নিশ্চিত করবে
app.use(async (_req, _res, next) => {
  await connectDB();
  next();
});

app.get("/", (_req, res) => {
  res.send("Bechedaw.com API Running");
});

app.use("/api/auth", authRoutes);
app.use("/api", publicRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/admin", adminRoutes);

if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  connectDB().then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  });
}

export default app;