import dotenv from "dotenv";
import mongoose from "mongoose";
import { PromoCode } from "../src/models/PromoCode.js";

dotenv.config();

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is required.");
}

await mongoose.connect(process.env.MONGODB_URI);

await PromoCode.findOneAndUpdate(
  { code: "PNMINFOTECH2026" },
  {
    code: "PNMINFOTECH2026",
    source: "PNM Infotech 2026 campaign",
    extraMonths: 2,
    discountAmount: 0,
    discountPercent: 0,
    active: true,
    startsAt: null,
    expiresAt: null,
    maxUses: null
  },
  { upsert: true, new: true }
);

console.log("Promo code PNMINFOTECH2026 is ready.");
await mongoose.disconnect();
