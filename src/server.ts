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


const allowedOrigins = [
  "http://localhost:3000",
  "https://bechedaw-client-sofian14.vercel.app",
  "https://bechedaw-client-git-main-sofian14.vercel.app",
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

// TypeScript CommonJS বিল্ডে dynamic import() কে require()-এ রূপান্তর হওয়া আটকাতে
const dynamicImport = new Function("specifier", "return import(specifier)") as (
  specifier: string
) => Promise<any>;

let cachedBetterAuthHandler: any = null;

async function getBetterAuthHandler() {
  if (cachedBetterAuthHandler) return cachedBetterAuthHandler;

  const [{ toNodeHandler }, { betterAuth }, { mongodbAdapter }, { MongoClient }] =
    await Promise.all([
      dynamicImport("better-auth/node"),
      dynamicImport("better-auth"),
      dynamicImport("better-auth/adapters/mongodb"),
      dynamicImport("mongodb"),
    ]);

  const client = new MongoClient(process.env.MONGODB_URI!);
  const db = client.db();

  const auth = betterAuth({
    database: mongodbAdapter(db),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:5000",
    basePath: "/api/auth",
    trustedOrigins: allowedOrigins,
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      },
    },
  });

  cachedBetterAuthHandler = toNodeHandler(auth);
  return cachedBetterAuthHandler;
}

// Better Auth রাউটগুলো অবশ্যই express.json()-এর আগে বসাতে হবে
app.all(
  /^\/api\/auth\/(sign-in|callback|get-session|sign-out).*/,
  async (req, res, next) => {
    try {
      const handler = await getBetterAuthHandler();
      return handler(req, res);
    } catch (err) {
      return next(err);
    }
  }
);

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