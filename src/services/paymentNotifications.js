import { SubscriptionOrder } from "../models/SubscriptionOrder.js";
import {
  sendPaymentNotCompleted,
  sendSubscriptionConfirmation
} from "./mailer.js";

const CLAIM_TIMEOUT_MS = 15 * 60 * 1000;

async function claimEmail(orderId, claimField, sentField) {
  const staleBefore = new Date(Date.now() - CLAIM_TIMEOUT_MS);
  return SubscriptionOrder.findOneAndUpdate(
    {
      _id: orderId,
      [sentField]: null,
      $or: [
        { [claimField]: null },
        { [claimField]: { $lt: staleBefore } }
      ]
    },
    { $set: { [claimField]: new Date() } },
    { new: true }
  );
}

async function releaseClaim(orderId, claimField) {
  await SubscriptionOrder.updateOne(
    { _id: orderId },
    { $set: { [claimField]: null } }
  );
}

async function finishClaim(orderId, claimField, sentField) {
  await SubscriptionOrder.updateOne(
    { _id: orderId },
    {
      $set: { [sentField]: new Date() },
      $unset: { [claimField]: 1 }
    }
  );
}

export async function sendConfirmationOnce(orderId, subscription) {
  const claimField = "confirmationEmailClaimedAt";
  const sentField = "confirmationEmailSentAt";
  const order = await claimEmail(orderId, claimField, sentField);

  if (!order) {
    return false;
  }

  try {
    const sent = await sendSubscriptionConfirmation(order, subscription);
    if (sent) {
      await finishClaim(orderId, claimField, sentField);
      return true;
    }
    await releaseClaim(orderId, claimField);
    return false;
  } catch (error) {
    await releaseClaim(orderId, claimField);
    throw error;
  }
}

export async function sendFailureOnce(orderId) {
  const claimField = "failureEmailClaimedAt";
  const sentField = "failureEmailSentAt";
  const order = await claimEmail(orderId, claimField, sentField);

  if (!order) {
    return false;
  }

  try {
    const sent = await sendPaymentNotCompleted(order);
    if (sent) {
      await finishClaim(orderId, claimField, sentField);
      return true;
    }
    await releaseClaim(orderId, claimField);
    return false;
  } catch (error) {
    await releaseClaim(orderId, claimField);
    throw error;
  }
}
