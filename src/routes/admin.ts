import { Router } from "express";
import {
  User,
  SellerApplication,
  Listing,
  Category,
  Order,
  Payment,
  Review,
} from "../models/schemas";
import { verifyAuth, requireRole, AuthRequest } from "../middleware/auth";

const router = Router();
router.use(verifyAuth, requireRole("admin"));

// Users management
router.get("/users", async (req, res) => {
  const q = String(req.query.search || "");
  const filter = q
    ? {
        $or: [
          { name: { $regex: q, $options: "i" } },
          { email: { $regex: q, $options: "i" } },
        ],
      }
    : {};
  const users = await User.find(filter).select("-password").sort({ createdAt: -1 });
  res.json(users);
});

router.patch("/users/:id/ban", async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { isBanned: Boolean(req.body.isBanned) },
    { new: true }
  ).select("-password");
  res.json(user);
});

router.patch("/users/:id/promote-seller", async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { role: "seller", sellerStatus: "approved" },
    { new: true }
  ).select("-password");
  res.json(user);
});

// Seller applications & accounts
router.get("/sellers", async (req, res) => {
  const status = String(req.query.status || "");
  const filter: any = { role: "seller" };
  if (status) filter.sellerStatus = status;
  const [sellers, applications] = await Promise.all([
    User.find(filter).select("-password").sort({ createdAt: -1 }),
    SellerApplication.find(status ? { status } : {})
      .populate("userId", "name email role sellerStatus")
      .sort({ createdAt: -1 }),
  ]);
  res.json({ sellers, applications });
});

router.patch("/applications/:id/review", async (req: AuthRequest, res) => {
  const { decision } = req.body; // "approved" | "rejected"
  if (!["approved", "rejected"].includes(decision)) {
    return res.status(400).json({ message: "Decision must be approved or rejected" });
  }

  const appDoc = await SellerApplication.findByIdAndUpdate(
    req.params.id,
    {
      status: decision,
      reviewedBy: req.user._id,
      reviewedAt: new Date(),
    },
    { new: true }
  );
  if (!appDoc) return res.status(404).json({ message: "Application not found" });

  await User.findByIdAndUpdate(appDoc.userId, {
    role: decision === "approved" ? "seller" : "user",
    sellerStatus: decision,
    businessName: appDoc.businessName,
    businessDescription: appDoc.businessDescription,
  });

  res.json(appDoc);
});

// Listings moderation
router.get("/listings", async (req, res) => {
  const status = String(req.query.status || "");
  const filter = status ? { status } : {};
  const listings = await Listing.find(filter)
    .populate("categoryId", "name")
    .populate("sellerId", "name email")
    .sort({ createdAt: -1 });
  res.json(listings);
});

router.patch("/listings/:id/moderate", async (req, res) => {
  const { status, isFeatured } = req.body;
  const update: any = {};
  if (status) update.status = status;
  if (typeof isFeatured === "boolean") update.isFeatured = isFeatured;
  const listing = await Listing.findByIdAndUpdate(req.params.id, update, { new: true });
  res.json(listing);
});

router.delete("/listings/:id", async (req, res) => {
  await Listing.findByIdAndDelete(req.params.id);
  res.json({ message: "Listing removed" });
});

// Categories CRUD
router.get("/categories", async (_req, res) => {
  const categories = await Category.find().sort({ createdAt: -1 });
  res.json(categories);
});

router.post("/categories", async (req, res) => {
  const cat = await Category.create(req.body);
  res.status(201).json(cat);
});

router.patch("/categories/:id", async (req, res) => {
  const cat = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(cat);
});

router.delete("/categories/:id", async (req, res) => {
  const count = await Listing.countDocuments({ categoryId: req.params.id });
  if (count > 0) {
    return res
      .status(400)
      .json({ message: "Cannot delete category with existing listings" });
  }
  await Category.findByIdAndDelete(req.params.id);
  res.json({ message: "Category deleted" });
});

// Orders, Transactions, Reviews
router.get("/orders", async (_req, res) => {
  const orders = await Order.find()
    .populate("buyerId", "name email")
    .populate("sellerId", "name email")
    .populate("listingId", "title")
    .sort({ createdAt: -1 });
  res.json(orders);
});

router.patch("/orders/:id/refund", async (req, res) => {
  const order = await Order.findByIdAndUpdate(
    req.params.id,
    { status: "refunded", paymentStatus: "refunded" },
    { new: true }
  );
  res.json(order);
});

router.get("/transactions", async (_req, res) => {
  const payments = await Payment.find().sort({ createdAt: -1 });
  res.json(payments);
});

router.get("/reviews", async (_req, res) => {
  const reviews = await Review.find()
    .populate("reviewerId", "name email")
    .populate("sellerId", "name email")
    .sort({ createdAt: -1 });
  res.json(reviews);
});

router.delete("/reviews/:id", async (req, res) => {
  await Review.findByIdAndDelete(req.params.id);
  res.json({ message: "Review removed" });
});

export default router;