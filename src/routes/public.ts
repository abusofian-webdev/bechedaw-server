import { Router } from "express";
import { Listing, Category, Review } from "../models/schemas";

const router = Router();

router.get("/listings", async (req, res) => {
  try {
    const {
      search,
      category,
      minPrice,
      maxPrice,
      condition,
      location,
      sort = "newest",
      page = "1",
      limit = "8",
      featured,
    } = req.query as Record<string, string>;

    const filter: any = { status: { $in: ["approved", "active"] } };

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }
    if (category) filter.categoryId = category;
    if (condition) filter.condition = condition;
    if (location) filter.location = { $regex: location, $options: "i" };
    if (featured === "true") filter.isFeatured = true;

    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }

    const sortMap: Record<string, any> = {
      newest: { createdAt: -1 },
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      popular: { views: -1 },
    };

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.max(1, Number(limit) || 8);
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      Listing.find(filter)
        .populate("categoryId", "name")
        .populate("sellerId", "name profileImage sellerStatus")
        .sort(sortMap[sort] || sortMap.newest)
        .skip(skip)
        .limit(limitNum),
      Listing.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch {
    res.status(500).json({ message: "Failed to fetch listings" });
  }
});

router.get("/listings/:id", async (req, res) => {
  try {
    const listing = await Listing.findByIdAndUpdate(
      req.params.id,
      { $inc: { views: 1 } },
      { new: true }
    )
      .populate("categoryId", "name")
      .populate("sellerId", "name profileImage businessName createdAt");
    if (!listing) return res.status(404).json({ message: "Listing not found" });
    const reviews = await Review.find({ sellerId: listing.sellerId })
      .populate("reviewerId", "name profileImage")
      .sort({ createdAt: -1 })
      .limit(10);
    res.json({ listing, reviews });
  } catch {
    res.status(500).json({ message: "Failed to fetch listing details" });
  }
});

router.get("/categories", async (_req, res) => {
  const categories = await Category.find({ isActive: true }).sort({ name: 1 });
  res.json(categories);
});

export default router;