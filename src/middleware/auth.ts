import { Request, Response, NextFunction } from "express";
import { jwtVerify, createRemoteJWKSet } from "jose";
import { User } from "../models/schemas";

export interface AuthRequest extends Request {
  user?: any;
}

const authBaseUrl = process.env.BETTER_AUTH_URL || "http://localhost:5000";
const JWKS = createRemoteJWKSet(new URL(`${authBaseUrl}/api/auth/jwks`));

export const verifyAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized: No token provided" });
    }
    const token = authHeader.split(" ")[1];
    const { payload } = await jwtVerify(token, JWKS);

    const dbUser = await User.findById(payload.sub || payload.id);
    if (!dbUser || dbUser.isBanned) {
      return res.status(403).json({ message: "Account not found or banned" });
    }

    req.user = dbUser;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

export const requireRole =
  (...roles: string[]) =>
  (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden: Insufficient permissions" });
    }
    next();
  };

export const requireApprovedSeller = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (req.user?.role !== "seller" || req.user?.sellerStatus !== "approved") {
    return res
      .status(403)
      .json({ message: "Forbidden: Seller account is not approved yet" });
  }
  next();
};