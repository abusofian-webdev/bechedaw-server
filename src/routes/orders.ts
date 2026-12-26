import { Router } from "express";
import Stripe from "stripe";
import { Listing, Order, Payment } from "../models/schemas";
import { verifyAuth, AuthRequest } from "../middleware/auth";

const router = Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "");

router.post("/checkout", verifyAuth, async (req: AuthRequest, res) => {
  try {
    const { listingId, shippingAddress } = req.body;
    const listing = await Listing.findById(listingId);
    if (!listing || !["approved", "active"].includes(listing.status)) {
      return res.status(400).json({ message: "Listing not available" });
    }

    const order = await Order.create({
      buyerId: req.user._id,
      sellerId: listing.sellerId,
      listingId: listing._id,
      amount: listing.price,
      shippingAddress,
      status: "pending",
      paymentStatus: "unpaid",
    });

    const session = await stripe.checkout.sessions.create({
    //   payment_method_types: ["card"],
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: { name: listing.title },
            unit_amount: Math.round(listing.price * 100),
          },
          quantity: 1,
        },
      ],
      metadata: { orderId: order._id.toString() },
      success_url: `${process.env.CLIENT_URL}/dashboard/user?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.CLIENT_URL}/listings/${listing._id}?payment=cancelled`,
    });

    res.json({ url: session.url, orderId: order._id });
  } catch {
    res.status(500).json({ message: "Checkout session creation failed" });
  }
});

router.post("/verify", verifyAuth, async (req: AuthRequest, res) => {
  try {
    const { sessionId } = req.body;
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") {
      return res.status(400).json({ message: "Payment not completed" });
    }

    const orderId = session.metadata?.orderId;
    const existingPayment = await Payment.findOne({ transactionId: session.id });
    if (existingPayment) {
      return res.json({ message: "Already verified", payment: existingPayment });
    }

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });

    const payment = await Payment.create({
      orderId: order._id,
      transactionId: session.id,
      amount: order.amount,
      method: "stripe",
      status: "paid",
      gatewayResponse: { paymentIntent: session.payment_intent },
    });

    order.paymentStatus = "paid";
    order.status = "confirmed";
    await order.save();

    await Listing.findByIdAndUpdate(order.listingId, { status: "sold" });

    res.json({ message: "Payment verified successfully", order, payment });
  } catch {
    res.status(500).json({ message: "Payment verification failed" });
  }
});

export default router;