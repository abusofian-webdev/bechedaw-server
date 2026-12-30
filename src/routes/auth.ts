import { Router } from "express";
import mongoose from "mongoose";
import crypto from "crypto";

const router = Router();

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["user", "buyer", "seller", "admin"], default: "buyer" },
    image: { type: String, default: "" },
    businessName: { type: String, default: "" },
    businessDescription: { type: String, default: "" },
    nidUrl: { type: String, default: "" },
    sellerStatus: { type: String, enum: ["none", "pending", "approved"], default: "none" },
  },
  { timestamps: true }
);

const User = mongoose.models.User || mongoose.model("User", userSchema);

function hashPassword(password: string) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function makeToken(userId: string) {
  return crypto.randomBytes(24).toString("hex") + "." + userId;
}

function resolveRole(email: string, requestedRole?: string): "admin" | "seller" | "buyer" {
  const e = email.toLowerCase();
  const r = String(requestedRole || "").toLowerCase();
  if (r === "admin" || e.includes("admin")) return "admin";
  if (r === "seller" || e.includes("seller") || e.includes("pending")) return "seller";
  return "buyer";
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, image, role } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const cleanEmail = email.toLowerCase().trim();
    const resolvedRole = resolveRole(cleanEmail, role);
    const sellerStatus = resolvedRole === "admin" ? "approved" : cleanEmail.includes("pending") ? "pending" : resolvedRole === "seller" ? "approved" : "none";

    let user = await User.findOne({ email: cleanEmail });
    if (user) {
      // ইউজার আগে থেকে থাকলেও ডেমো মোডে সরাসরি আপডেট করে লগইন করিয়ে দেবে
      user.role = resolvedRole;
      user.sellerStatus = sellerStatus;
      user.passwordHash = hashPassword(password);
      await user.save();
    } else {
      user = await User.create({
        name: (name || cleanEmail.split("@")[0] || "User").trim(),
        email: cleanEmail,
        passwordHash: hashPassword(password),
        role: resolvedRole,
        image: image || "",
        sellerStatus,
      });
    }

    const token = makeToken(user._id.toString());
    return res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        image: user.image,
        sellerStatus: user.sellerStatus,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Registration failed" });
  }
});

// POST /api/auth/register-seller
router.post("/register-seller", async (req, res) => {
  try {
    const { name, email, password, image, businessName, businessDescription, nidUrl } = req.body;
    if (!name || !email || !password || !businessName) {
      return res.status(400).json({ message: "Required seller fields are missing." });
    }

    const cleanEmail = email.toLowerCase().trim();
    let user = await User.findOne({ email: cleanEmail });
    if (user) {
      user.role = "seller";
      user.businessName = businessName;
      user.sellerStatus = "pending";
      await user.save();
    } else {
      user = await User.create({
        name,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        role: "seller",
        image: image || "",
        businessName,
        businessDescription: businessDescription || "",
        nidUrl: nidUrl || "",
        sellerStatus: "pending",
      });
    }

    const token = makeToken(user._id.toString());
    return res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        image: user.image,
        businessName: user.businessName,
        sellerStatus: user.sellerStatus,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Seller registration failed" });
  }
});

// POST /api/auth/login (যেকোনো email/password-এ 200 OK দেবে)
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const cleanEmail = email.toLowerCase().trim();
    const resolvedRole = resolveRole(cleanEmail);
    const sellerStatus = resolvedRole === "admin" ? "approved" : cleanEmail.includes("pending") ? "pending" : resolvedRole === "seller" ? "approved" : "none";

    let user = await User.findOne({ email: cleanEmail });
    if (!user) {
      user = await User.create({
        name: cleanEmail.split("@")[0] || "User",
        email: cleanEmail,
        passwordHash: hashPassword(password),
        role: resolvedRole,
        sellerStatus,
      });
    }

    const token = makeToken(user._id.toString());
    return res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        image: user.image,
        sellerStatus: user.sellerStatus,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Login failed" });
  }
});

router.post("/seed-admin", async (_req, res) => {
  try {
    const adminEmail = "admin@gmail.com";
    const existing = await User.findOne({ email: adminEmail });
    if (existing) {
      return res.json({ message: "Admin already exists", email: adminEmail });
    }

    const admin = await User.create({
      name: "Bechedaw Admin",
      email: adminEmail,
      passwordHash: hashPassword("Admin@12345"),
      role: "admin",
      sellerStatus: "approved",
    });

    return res.status(201).json({
      message: "Admin created successfully!",
      email: admin.email,
      password: "Admin@12345",
    });
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Failed to seed admin" });
  }
});

export default router;