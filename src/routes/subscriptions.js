import express from "express";
import crypto from "crypto";
import { config } from "../config.js";
import { SubscriptionOrder } from "../models/SubscriptionOrder.js";
import { calculateSubscriptionPricing } from "../services/pricing.js";
import { createPhonePePayment } from "../services/phonepe.js";

export const subscriptionsRouter = express.Router();

function createTxnId() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const random = crypto.randomBytes(16).toString("hex").toUpperCase();
  return `PNM-RMS-${date}-${random}`;
}

function validateCustomerPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Invalid checkout request.");
  }

  const requiredStrings = ["customerName", "customerEmail", "customerPhone", "businessName"];
  if (requiredStrings.some((field) => typeof body[field] !== "string")) {
    throw new Error("Please fill all customer and business details.");
  }

  if (!body.customerName || !body.customerEmail || !body.customerPhone || !body.businessName) {
    throw new Error("Please fill all customer and business details.");
  }

  if (body.customerName.trim().length > 100 || body.businessName.trim().length > 150) {
    throw new Error("Customer or business name is too long.");
  }

  if (
    body.customerEmail.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail)
  ) {
    throw new Error("Please enter a valid email address.");
  }

  if (!/^[0-9]{10}$/.test(body.customerPhone)) {
    throw new Error("Please enter a valid 10 digit mobile number.");
  }

  if (String(body.notes || "").length > 1000) {
    throw new Error("Notes cannot exceed 1000 characters.");
  }
}

function getTestPaymentAmount(value) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Please enter a valid test payment amount.");
  }

  if (amount > config.testPayment.maxAmount || amount > config.purchase.maxAmount) {
    throw new Error("Test payment amount exceeds the allowed limit.");
  }

  return amount;
}

function validateTestPaymentAccess(accessCode) {
  if (!config.testPayment.enabled) {
    throw new Error("Test payments are disabled.");
  }

  if (!config.testPayment.accessCode) {
    if (config.nodeEnv === "production") {
      throw new Error("Test payments are not configured.");
    }
    return;
  }

  const receivedHash = crypto
    .createHash("sha256")
    .update(String(accessCode || ""))
    .digest();
  const expectedHash = crypto
    .createHash("sha256")
    .update(config.testPayment.accessCode)
    .digest();

  if (
    receivedHash.length !== expectedHash.length
    || !crypto.timingSafeEqual(receivedHash, expectedHash)
  ) {
    throw new Error("Invalid test payment access code.");
  }
}

subscriptionsRouter.post("/create-payment", async (req, res) => {
  try {
    validateCustomerPayload(req.body);
    const pricing = await calculateSubscriptionPricing(req.body);

    const order = await SubscriptionOrder.create({
      txnid: createTxnId(),
      customerName: req.body.customerName.trim(),
      customerEmail: req.body.customerEmail.trim().toLowerCase(),
      customerPhone: req.body.customerPhone.trim(),
      businessName: req.body.businessName.trim(),
      notes: String(req.body.notes || "").trim(),
      planYears: pricing.planYears,
      paidMonths: pricing.paidMonths,
      serviceMonths: pricing.serviceMonths,
      bedCount: pricing.bedCount,
      shopCount: pricing.shopCount,
      bedRatePerMonth: pricing.bedRatePerMonth,
      shopRatePerMonth: pricing.shopRatePerMonth,
      bedTotal: pricing.bedTotal,
      shopTotal: pricing.shopTotal,
      discountTotal: pricing.discountTotal,
      amount: pricing.amount,
      promoCode: pricing.promoCode,
      promoApplied: pricing.promoApplied,
      promoExtraMonths: pricing.promoExtraMonths,
      status: "pending"
    });

    const phonepePayment = await createPhonePePayment(order);

    res.json({
      paymentUrl: phonepePayment.redirectUrl,
      txnid: order.txnid
    });
  } catch (error) {
    console.error(error);
    const message = error.message || "Unable to create payment.";
    res.status(400).json({
      message: config.nodeEnv === "production"
        ? "Unable to create payment. Please verify the details and try again."
        : message
    });
  }
});

subscriptionsRouter.post("/create-test-payment", async (req, res) => {
  try {
    validateCustomerPayload({
      ...req.body,
      businessName: req.body?.businessName || "PNM Payment Gateway Live Test"
    });
    validateTestPaymentAccess(req.body.accessCode);
    const testAmount = getTestPaymentAmount(req.body.testAmount);

    const order = await SubscriptionOrder.create({
      txnid: createTxnId(),
      customerName: req.body.customerName.trim(),
      customerEmail: req.body.customerEmail.trim().toLowerCase(),
      customerPhone: req.body.customerPhone.trim(),
      businessName: String(req.body.businessName || "PNM Payment Gateway Live Test").trim(),
      notes: `Rs. ${testAmount} live payment gateway verification. No software subscription is activated.`,
      planYears: 1,
      paidMonths: 0,
      serviceMonths: 0,
      bedCount: 0,
      shopCount: 0,
      bedRatePerMonth: 0,
      shopRatePerMonth: 0,
      bedTotal: 0,
      shopTotal: 0,
      discountTotal: 0,
      amount: testAmount,
      promoCode: "",
      promoApplied: false,
      promoExtraMonths: 0,
      checkoutType: "gateway_test",
      status: "pending"
    });

    const phonepePayment = await createPhonePePayment(order);

    res.json({
      paymentUrl: phonepePayment.redirectUrl,
      txnid: order.txnid
    });
  } catch (error) {
    console.error(error);
    const message = error.message || "Unable to create test payment.";
    res.status(400).json({
      message: config.nodeEnv === "production"
        ? "Unable to create test payment. Please verify the details and try again."
        : message
    });
  }
});
