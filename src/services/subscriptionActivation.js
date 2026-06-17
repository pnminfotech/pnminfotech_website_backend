import { Subscription } from "../models/Subscription.js";
import { SubscriptionOrder } from "../models/SubscriptionOrder.js";
import { markPromoUsed } from "./pricing.js";
import { sendConfirmationOnce } from "./paymentNotifications.js";

function addMonths(date, months) {
  const copy = new Date(date);
  copy.setMonth(copy.getMonth() + months);
  return copy;
}

export async function activateSubscription(order, payload, options = {}) {
  const { notify = true } = options;
  let subscription;
  const startsAt = new Date();
  const payment = payload.paymentDetails?.find((item) => item.state === "COMPLETED")
    || payload.paymentDetails?.[0]
    || {};
  const claimedOrder = await SubscriptionOrder.findOneAndUpdate(
    { _id: order._id, status: { $ne: "paid" } },
    {
      $set: {
        status: "paid",
        phonepeOrderId: String(payload.orderId || ""),
        phonepeTransactionId: String(payment.transactionId || ""),
        phonepePaymentMode: String(payment.paymentMode || ""),
        phonepeRawResponse: payload,
        paidAt: startsAt
      }
    },
    { new: true }
  );

  if (claimedOrder) {
    order = claimedOrder;
    if (order.promoApplied) {
      try {
        await markPromoUsed(order.promoCode);
      } catch (error) {
        console.error("Unable to update promo usage count:", error);
      }
    }
  } else {
    order = await SubscriptionOrder.findById(order._id);
  }

  const effectiveStartsAt = order.paidAt || startsAt;
  subscription = await Subscription.findOneAndUpdate(
    { orderId: order._id },
    {
      orderId: order._id,
      txnid: order.txnid,
      customerEmail: order.customerEmail,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      businessName: order.businessName,
      startsAt: effectiveStartsAt,
      endsAt: addMonths(effectiveStartsAt, order.serviceMonths),
      status: "active"
    },
    { new: true, upsert: true }
  );

  if (subscription && notify) {
    try {
      await sendConfirmationOnce(order._id, subscription);
    } catch (error) {
      console.error("Unable to send subscription confirmation email:", error);
    }
  }

  return subscription;
}

export async function markGatewayTestPaymentPaid(order, payload) {
  const startsAt = new Date();
  const payment = payload.paymentDetails?.find((item) => item.state === "COMPLETED")
    || payload.paymentDetails?.[0]
    || {};

  return SubscriptionOrder.findOneAndUpdate(
    { _id: order._id, status: { $ne: "paid" } },
    {
      $set: {
        status: "paid",
        phonepeOrderId: String(payload.orderId || ""),
        phonepeTransactionId: String(payment.transactionId || ""),
        phonepePaymentMode: String(payment.paymentMode || ""),
        phonepeRawResponse: payload,
        paidAt: startsAt
      }
    },
    { new: true }
  );
}
