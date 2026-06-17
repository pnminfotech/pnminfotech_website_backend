import crypto from "crypto";
import express from "express";
import { config } from "../config.js";
import { PaymentEvent } from "../models/PaymentEvent.js";
import { SubscriptionOrder } from "../models/SubscriptionOrder.js";
import { getPhonePeOrderStatus } from "../services/phonepe.js";
import {
  activateSubscription,
  markGatewayTestPaymentPaid
} from "../services/subscriptionActivation.js";
import {
  sendConfirmationOnce,
  sendFailureOnce
} from "../services/paymentNotifications.js";

export const phonepeRouter = express.Router();
const MERCHANT_ORDER_ID_PATTERN = /^PNM-RMS-\d{8}-[A-F0-9]{8,32}$/;
const ALLOWED_WEBHOOK_EVENTS = new Set([
  "checkout.order.completed",
  "checkout.order.failed",
  "pg.order.completed",
  "pg.order.failed"
]);

function webhookAuthorization() {
  return crypto
    .createHash("sha256")
    .update(`${config.phonepe.webhookUsername}:${config.phonepe.webhookPassword}`)
    .digest("hex");
}

function isWebhookAuthorized(req) {
  const received = String(req.get("Authorization") || "");
  const expected = webhookAuthorization();
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length
    && crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

async function applyPhonePeStatus(order, payload, eventType, options = {}) {
  const { notify = true } = options;
  await PaymentEvent.create({
    gateway: "phonepe",
    eventType,
    txnid: order?.txnid || payload.merchantOrderId || "",
    status: payload.state || "",
    payload
  });

  if (!order) {
    return;
  }

  if (!payload || !["COMPLETED", "FAILED", "PENDING"].includes(payload.state)) {
    throw new Error("Unsupported PhonePe payment state.");
  }

  const expectedAmount = Math.round(Number(order.amount) * 100);
  const receivedAmount = Number(payload.amount);
  if (!Number.isSafeInteger(receivedAmount) || receivedAmount !== expectedAmount) {
    await SubscriptionOrder.updateOne(
      { _id: order._id, status: { $ne: "paid" } },
      {
        $set: {
          status: "verification_failed",
          phonepeRawResponse: payload
        }
      }
    );
    throw new Error("PhonePe payment amount verification failed.");
  }

  if (payload.state === "COMPLETED") {
    if (order.checkoutType === "gateway_test") {
      await markGatewayTestPaymentPaid(order, payload);
      return { orderId: order._id, subscription: null, checkoutType: order.checkoutType };
    }

    const subscription = await activateSubscription(order, payload, { notify });
    return { orderId: order._id, subscription, checkoutType: order.checkoutType };
  } else if (payload.state === "FAILED") {
    const failedOrder = await SubscriptionOrder.findOneAndUpdate(
      { _id: order._id, status: { $ne: "paid" } },
      { $set: { status: "failed", phonepeRawResponse: payload } },
      { new: true }
    );
    if (failedOrder && notify) {
      try {
        await sendFailureOnce(failedOrder._id);
      } catch (error) {
        console.error("Unable to send unsuccessful payment email:", error);
      }
    }
    return { orderId: order._id, subscription: null, checkoutType: order.checkoutType };
  }

  return { orderId: order._id, subscription: null, checkoutType: order.checkoutType };
}

phonepeRouter.get("/redirect", async (req, res) => {
  const merchantOrderId = String(req.query.merchantOrderId || "");

  try {
    if (!MERCHANT_ORDER_ID_PATTERN.test(merchantOrderId)) {
      return res.redirect(`${config.frontendBaseUrl}/payment-failed.html?payment=invalid`);
    }

    const order = await SubscriptionOrder.findOne({ txnid: merchantOrderId });
    if (!order) {
      return res.redirect(`${config.frontendBaseUrl}/payment-failed.html?payment=unknown`);
    }

    const status = await getPhonePeOrderStatus(merchantOrderId);
    await applyPhonePeStatus(order, status, "redirect_status_check");

    if (status.state === "COMPLETED") {
      if (order.checkoutType === "gateway_test") {
        return res.redirect(`${config.frontendBaseUrl}/payment-test-success.html?txnid=${encodeURIComponent(merchantOrderId)}`);
      }
      return res.redirect(`${config.frontendBaseUrl}/payment-success.html?txnid=${encodeURIComponent(merchantOrderId)}`);
    }
    if (status.state === "PENDING") {
      if (order.checkoutType === "gateway_test") {
        return res.redirect(`${config.frontendBaseUrl}/payment-test.html?payment=pending&txnid=${encodeURIComponent(merchantOrderId)}`);
      }
      return res.redirect(`${config.frontendBaseUrl}/payment.html?payment=pending&txnid=${encodeURIComponent(merchantOrderId)}`);
    }
    return res.redirect(`${config.frontendBaseUrl}/payment-failed.html?txnid=${encodeURIComponent(merchantOrderId)}`);
  } catch (error) {
    console.error(error);
    return res.redirect(`${config.frontendBaseUrl}/payment-failed.html?payment=verification_error`);
  }
});

phonepeRouter.post("/webhook", async (req, res) => {
  try {
    if (!isWebhookAuthorized(req)) {
      return res.status(401).json({ message: "Invalid webhook authorization." });
    }

    const event = String(req.body?.event || "");
    const payload = req.body?.payload || {};
    if (!ALLOWED_WEBHOOK_EVENTS.has(event)) {
      return res.status(400).json({ message: "Unsupported webhook event." });
    }

    const merchantOrderId = String(
      payload.merchantOrderId
      || payload.originalMerchantOrderId
      || ""
    );
    if (!MERCHANT_ORDER_ID_PATTERN.test(merchantOrderId)) {
      return res.status(400).json({ message: "Invalid merchant order ID." });
    }
    const order = await SubscriptionOrder.findOne({ txnid: merchantOrderId });

    const result = await applyPhonePeStatus(order, payload, event || "webhook", {
      notify: false
    });
    res.json({ ok: true });

    setImmediate(async () => {
      try {
        if (result?.checkoutType === "gateway_test") {
          return;
        }
        if (payload.state === "COMPLETED" && result?.subscription) {
          await sendConfirmationOnce(result.orderId, result.subscription);
        } else if (payload.state === "FAILED" && result?.orderId) {
          await sendFailureOnce(result.orderId);
        }
      } catch (error) {
        console.error("Unable to send webhook payment notification:", error);
      }
    });
    return;
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Webhook processing failed." });
  }
});
