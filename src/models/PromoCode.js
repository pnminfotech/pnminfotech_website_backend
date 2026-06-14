import mongoose from "mongoose";

const promoCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  source: { type: String, default: "" },
  extraMonths: { type: Number, default: 0, min: 0 },
  discountAmount: { type: Number, default: 0, min: 0 },
  discountPercent: { type: Number, default: 0, min: 0, max: 100 },
  active: { type: Boolean, default: true },
  startsAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  maxUses: { type: Number, default: null },
  usedCount: { type: Number, default: 0, min: 0 }
}, { timestamps: true });

export const PromoCode = mongoose.model("PromoCode", promoCodeSchema);
