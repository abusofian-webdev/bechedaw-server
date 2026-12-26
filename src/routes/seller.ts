import { Router } from "express";
import { Listing, Order, SellerApplication, User } from "../models/schemas";
import {
  verifyAuth,
  requireApprovedSeller,
  AuthRequest,
} from "../middleware/auth";

const router = Router();

// User/Buyer submits "Become a Seller" application
router.post("/apply", verifyAuth, async (req: AuthRequest, res) => {
  try {
    const { businessName, businessDescription, nidOrDocument } = req.body;
    if (!businessName || !businessDescription || !nidOrDocument) {
      return res.status(400).json({ message: "All application fields are required" });
    }

    const existing = await SellerApplication.findOne({
      userId: req.user._id,
      status: "pending",
    });
    if (existing) {
      return res.status(400).json({ message: "You already have a pending application" });
    }

    const appDoc = await SellerApplication.create({
      userId: req.user._id,
      businessName,
      businessDescription,
      nidOrDocument,
      status: "pending",
    });

    res.status(201).json(appDoc);
  } catch {
    res.status(500).json({ message: "Failed to submit seller application" });
  }
});

// Check own application status
router.get("/application-status", verifyAuth, async (req: AuthRequest, res) => {
  const latest = await SellerApplication.findOne({ userId: req.user._id }).sort({
    createdAt: -1,
  });
  res.json({ application: latest, sellerStatus: req.user.sellerStatus || null });
});

// Approved seller: My Listings
router.get("/listings", verifyAuth, requireApprovedSeller, async (req: AuthRequest, res) => {
  const items = await Listing.find({ sellerId: req.user._id })
    .populate("categoryId", "name")
    .sort({ createdAt: -1 });
  res.json(items);
});

// Approved seller: Create Listing (always starts as pending for admin approval)
router.post("/listings", verifyAuth, requireApprovedSeller, async (req: AuthRequest, res) => {
  try {
    const { title, description, images, price, categoryId, condition, location } =
      req.body;

    if (!title || !description || !price || !categoryId || !condition || !location) {
      return res.status(400).json({ message: "Missing required listing fields" });
    }
    if (Number(price) <= 0) {
      return res.status(400).json({ message: "Price must be greater than 0" });
    }

    const listing = await Listing.create({
      title,
      description,
      images: Array.isArray(images) && images.length ? images : ["/placeholder.png"],
      price: Number(price),
      categoryId,
      condition,
      location,
      sellerId: req.user._id,
      status: "pending",
      isFeatured: false,
    });

    res.status(201).json(listing);
  } catch {
    res.status(500).json({ message: "Failed to create listing" });
  }
});

// Approved seller: Edit Listing
router.patch(
  "/listings/:id",
  verifyAuth,
  requireApprovedSeller,
  async (req: AuthRequest, res) => {
    const listing = await Listing.findOne({
      _id: req.params.id,
      sellerId: req.user._id,
    });
    if (!listing) return res.status(404).json({ message: "Listing not found" });

    const allowed = ["title", "description", "images", "price", "categoryId", "condition", "location"];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        (listing as any)[key] = req.body[key];
      }
    }
    if (listing.status === "approved" || listing.status === "active") {
      listing.status = "pending"; // re-moderate after edit
    }
    await listing.save();
    res.json(listing);
  }
);

// Approved seller: Delete Listing (keep historical orders intact)
router.delete(
  "/listings/:id",
  verifyAuth,
  requireApprovedSeller,
  async (req: AuthRequest, res) => {
    const listing = await Listing.findOneAndDelete({
      _id: req.params.id,
      sellerId: req.user._id,
    });
    if (!listing) return res.status(404).json({ message: "Listing not found" });
    res.json({ message: "Listing deleted; historical orders preserved" });
  }
);

// Approved seller: My Sales
router.get("/sales", verifyAuth, requireApprovedSeller, async (req: AuthRequest, res) => {
  const orders = await Order.find({ sellerId: req.user._id })
    .populate("buyerId", "name email phone")
    .populate("listingId", "title price")
    .sort({ createdAt: -1 });
  res.json(orders);
});

// Approved seller: Update order shipping status
router.patch(
  "/sales/:orderId/status",
  verifyAuth,
  requireApprovedSeller,
  async (req: AuthRequest, res) => {
    const { status } = req.body;
    if (!["shipped", "delivered"].includes(status)) {
      return res.status(400).json({ message: "Invalid shipping status" });
    }
    const order = await Order.findOneAndUpdate(
      { _id: req.params.orderId, sellerId: req.user._id },
      { status },
      { new: true }
    );
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  }
);

// Update seller business profile
router.patch("/profile", verifyAuth, async (req: AuthRequest, res) => {
  const { name, profileImage, phone, address, businessName, businessDescription } =
    req.body;
  const updated = await User.findByIdAndUpdate(
    req.user._id,
    {
      ...(name !== undefined && { name }),
      ...(profileImage !== undefined && { profileImage }),
      ...(phone !== undefined && { phone }),
      ...(address !== undefined && { address }),
      ...(businessName !== undefined && { businessName }),
      ...(businessDescription !== undefined && { businessDescription }),
    },
    { new: true }
  ).select("-password");
  res.json(updated);
});

export default router;