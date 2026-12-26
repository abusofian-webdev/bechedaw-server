import { Router } from "express";
import mongoose from "mongoose";
import { User, Listing, Order, SellerApplication } from "../models/schemas";
import { verifyAuth, requireRole, requireApprovedSeller, AuthRequest } from "../middleware/auth";

const router = Router();

router.get("/admin", verifyAuth, requireRole("admin"), async (_req, res) => {
  try {
    const [
      totalUsers,
      sellerStats,
      listingStatusDist,
      orderStats,
      monthlyOrders,
      popularCategories,
      pendingApplications,
    ] = await Promise.all([
      User.countDocuments({ role: "user" }),
      User.aggregate([
        { $match: { role: "seller" } },
        { $group: { _id: "$sellerStatus", count: { $sum: 1 } } },
      ]),
      Listing.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Order.aggregate([
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: {
              $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
            },
          },
        },
      ]),
      Order.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
            orders: { $sum: 1 },
            revenue: {
              $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Listing.aggregate([
        { $group: { _id: "$categoryId", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: "categories",
            localField: "_id",
            foreignField: "_id",
            as: "category",
          },
        },
        { $unwind: "$category" },
        { $project: { name: "$category.name", count: 1 } },
      ]),
      SellerApplication.countDocuments({ status: "pending" }),
    ]);

    res.json({
      totalUsers,
      sellerStats,
      listingStatusDist,
      totalOrders: orderStats[0]?.totalOrders || 0,
      totalRevenue: orderStats[0]?.totalRevenue || 0,
      monthlyOrders,
      popularCategories,
      pendingApplications,
    });
  } catch {
    res.status(500).json({ message: "Analytics aggregation failed" });
  }
});

router.get(
  "/seller",
  verifyAuth,
  requireApprovedSeller,
  async (req: AuthRequest, res) => {
    const sellerObjId = new mongoose.Types.ObjectId(req.user._id);
    const [listingStats, salesStats] = await Promise.all([
      Listing.aggregate([
        { $match: { sellerId: sellerObjId } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { sellerId: sellerObjId } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: {
              $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
            },
            pendingShipments: {
              $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] },
            },
          },
        },
      ]),
    ]);
    res.json({
      listingStats,
      totalOrders: salesStats[0]?.totalOrders || 0,
      totalRevenue: salesStats[0]?.totalRevenue || 0,
      pendingShipments: salesStats[0]?.pendingShipments || 0,
    });
  }
);

export default router;