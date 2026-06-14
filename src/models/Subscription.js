import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: "SubscriptionOrder", required: true, unique: true },
  txnid: { type: String, required: true, unique: true },
  customerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
  customerName: { type: String, required: true },
  customerPhone: { type: String, required: true },
  businessName: { type: String, required: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  status: { type: String, enum: ["active", "expired", "cancelled"], default: "active", index: true }
}, { timestamps: true });

export const Subscription = mongoose.model("Subscription", subscriptionSchema);
