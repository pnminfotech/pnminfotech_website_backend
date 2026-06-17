import mongoose from "mongoose";

const subscriptionOrderSchema = new mongoose.Schema({
  txnid: { type: String, required: true, unique: true, index: true },
  customerName: { type: String, required: true },
  customerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
  customerPhone: { type: String, required: true },
  businessName: { type: String, required: true },
  notes: { type: String, default: "" },
  planYears: { type: Number, required: true },
  paidMonths: { type: Number, required: true },
  serviceMonths: { type: Number, required: true },
  bedCount: { type: Number, required: true },
  shopCount: { type: Number, required: true },
  bedRatePerMonth: { type: Number, required: true },
  shopRatePerMonth: { type: Number, required: true },
  bedTotal: { type: Number, required: true },
  shopTotal: { type: Number, required: true },
  discountTotal: { type: Number, default: 0 },
  amount: { type: Number, required: true },
  promoCode: { type: String, default: "" },
  promoApplied: { type: Boolean, default: false },
  promoExtraMonths: { type: Number, default: 0 },
  checkoutType: {
    type: String,
    enum: ["subscription", "gateway_test"],
    default: "subscription",
    index: true
  },
  status: {
    type: String,
    enum: ["pending", "paid", "failed", "cancelled", "verification_failed"],
    default: "pending",
    index: true
  },
  phonepeOrderId: { type: String, default: "" },
  phonepeTransactionId: { type: String, default: "" },
  phonepePaymentMode: { type: String, default: "" },
  phonepeRawResponse: { type: mongoose.Schema.Types.Mixed, default: null },
  paidAt: { type: Date, default: null },
  confirmationEmailClaimedAt: { type: Date, default: null },
  confirmationEmailSentAt: { type: Date, default: null },
  failureEmailClaimedAt: { type: Date, default: null },
  failureEmailSentAt: { type: Date, default: null }
}, { timestamps: true });

export const SubscriptionOrder = mongoose.model("SubscriptionOrder", subscriptionOrderSchema);
