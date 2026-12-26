import { Router } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Listing, Category } from "../models/schemas";

const router = Router();
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

router.post("/chat", async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string") {
      return res.status(400).json({ message: "Message is required" });
    }

    const [listings, categories] = await Promise.all([
      Listing.find({ status: { $in: ["approved", "active"] } })
        .select("title description price condition location categoryId")
        .populate("categoryId", "name")
        .limit(40)
        .lean(),
      Category.find({ isActive: true }).select("name").lean(),
    ]);

    const systemPrompt = `
You are "Bechedaw Assistant", the official AI shopping assistant for Bechedaw.com.
Rules:
1. Only recommend products from the real listings below. Never invent listings, prices, or availability.
2. If nothing matches, say so clearly and suggest checking categories or adjusting budget/location.
3. Help with conditions, pricing, buying/selling steps, verification, payments, and reviews.

Categories: ${JSON.stringify(categories.map((c: any) => c.name))}
Listings: ${JSON.stringify(
      listings.map((l: any) => ({
        id: l._id,
        title: l.title,
        price: `${l.price} BDT`,
        condition: l.condition,
        location: l.location,
        category: l.categoryId?.name || "General",
      }))
    )}
`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent(`${systemPrompt}\n\nUser: ${message}`);
    res.json({ reply: result.response.text() });
  } catch (error) {
    console.error("AI Error:", error);
    res.status(500).json({ message: "AI Assistant is temporarily unavailable." });
  }
});

export default router;