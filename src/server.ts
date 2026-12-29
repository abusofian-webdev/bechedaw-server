import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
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
    // Postman/Server-to-server রিকোয়েস্টে origin থাকে না
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

// CORS middleware সবার আগে রাখো
app.use(cors(corsOptions));

// Preflight OPTIONS রিকোয়েস্ট সরাসরি 204/200 দিয়ে পাস করবে (কোনো redirect হবে না)
app.options("*", cors(corsOptions));

app.use(express.json());

// MongoDB cached connection (Vercel-এর জন্য জরুরি)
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

// প্রতিটি API রিকোয়েস্টের আগে DB কানেক্ট নিশ্চিত করবে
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