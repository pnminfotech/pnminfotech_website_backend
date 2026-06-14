import { PromoCode } from "../models/PromoCode.js";
import { config } from "../config.js";

export const BED_RATE_PER_MONTH = 20;
export const SHOP_RATE_PER_MONTH = 30;
const VALID_PLAN_YEARS = [1, 2, 3];

function toPositiveInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : 0;
}

function normalizePromoCode(code) {
  return String(code || "").trim().toUpperCase();
}

async function findValidPromoCode(code) {
  const normalizedCode = normalizePromoCode(code);
  if (!normalizedCode) {
    return null;
  }

  const now = new Date();
  const promo = await PromoCode.findOne({
    code: normalizedCode,
    active: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }] },
      { $or: [{ maxUses: null }, { $expr: { $lt: ["$usedCount", "$maxUses"] } }] }
    ]
  });

  return promo;
}

export async function calculateSubscriptionPricing(input) {
  const planYears = Number(input.planYears);
  const bedCount = toPositiveInteger(input.bedCount);
  const shopCount = toPositiveInteger(input.shopCount);

  if (!VALID_PLAN_YEARS.includes(planYears)) {
    throw new Error("Invalid subscription plan.");
  }

  if (bedCount + shopCount <= 0) {
    throw new Error("At least one bed or shop is required.");
  }

  if (bedCount > config.purchase.maxUnits || shopCount > config.purchase.maxUnits) {
    throw new Error("Requested quantity exceeds the checkout limit.");
  }

  const promo = await findValidPromoCode(input.promoCode);
  const paidMonths = planYears * 12;
  const bedTotal = bedCount * BED_RATE_PER_MONTH * paidMonths;
  const shopTotal = shopCount * SHOP_RATE_PER_MONTH * paidMonths;
  const discountTotal = promo?.discountAmount || 0;
  const amountBeforePercentDiscount = Math.max(0, bedTotal + shopTotal - discountTotal);
  const percentDiscount = promo?.discountPercent
    ? Math.round((amountBeforePercentDiscount * promo.discountPercent) / 100)
    : 0;
  const amount = Math.max(0, amountBeforePercentDiscount - percentDiscount);
  const promoExtraMonths = promo?.extraMonths || 0;

  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > config.purchase.maxAmount) {
    throw new Error("Calculated payment amount is outside the allowed range.");
  }

  return {
    planYears,
    paidMonths,
    serviceMonths: paidMonths + promoExtraMonths,
    bedCount,
    shopCount,
    bedRatePerMonth: BED_RATE_PER_MONTH,
    shopRatePerMonth: SHOP_RATE_PER_MONTH,
    bedTotal,
    shopTotal,
    discountTotal: discountTotal + percentDiscount,
    amount,
    promoCode: promo?.code || "",
    promoApplied: Boolean(promo),
    promoExtraMonths,
    promo
  };
}

export async function markPromoUsed(code) {
  const normalizedCode = normalizePromoCode(code);
  if (!normalizedCode) {
    return;
  }

  await PromoCode.updateOne({ code: normalizedCode }, { $inc: { usedCount: 1 } });
}
