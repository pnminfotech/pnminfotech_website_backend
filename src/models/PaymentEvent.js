import mongoose from "mongoose";

const paymentEventSchema = new mongoose.Schema({
  gateway: { type: String, default: "phonepe" },
  eventType: { type: String, required: true },
  txnid: { type: String, default: "", index: true },
  status: { type: String, default: "" },
  payload: { type: mongoose.Schema.Types.Mixed, required: true }
}, { timestamps: true });

export const PaymentEvent = mongoose.model("PaymentEvent", paymentEventSchema);
