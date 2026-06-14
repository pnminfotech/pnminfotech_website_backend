import nodemailer from "nodemailer";
import { config } from "../config.js";

function canSendMail() {
  return Boolean(config.mail.host && config.mail.user && config.mail.pass && config.mail.from);
}

function createTransporter() {
  if (!canSendMail()) {
    return null;
  }

  return nodemailer.createTransport({
    host: config.mail.host,
    port: config.mail.port,
    secure: config.mail.secure,
    auth: {
      user: config.mail.user,
      pass: config.mail.pass
    }
  });
}

export async function verifyMailConfiguration() {
  const transporter = createTransporter();
  if (!transporter) {
    throw new Error("Mail is not configured. Fill the MAIL_* values in .env.");
  }

  await transporter.verify();
  return true;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function logDeliverySubmission(label, order, info) {
  const recipientStatus = (values = []) => values.map((email) => {
    const [local = "", domain = ""] = String(email).split("@");
    return `${local.slice(0, 2)}***@${domain}`;
  });
  console.log(`${label} queued by SMTP for ${order.txnid}`, {
    messageId: info.messageId,
    accepted: recipientStatus(info.accepted),
    rejected: recipientStatus(info.rejected),
    pending: recipientStatus(info.pending),
    response: info.response
  });
}

async function sendCustomerAndAdminCopies(transporter, order, message) {
  const { logLabel, ...mailOptions } = message;
  const customerInfo = await transporter.sendMail({
    ...mailOptions,
    to: order.customerEmail
  });
  logDeliverySubmission(`${logLabel} to subscriber`, order, customerInfo);

  if (
    config.mail.adminTo
    && config.mail.adminTo.toLowerCase() !== order.customerEmail.toLowerCase()
  ) {
    try {
      const adminInfo = await transporter.sendMail({
        ...mailOptions,
        to: config.mail.adminTo,
        subject: `[Admin Copy] ${message.subject}`
      });
      logDeliverySubmission(`${logLabel} to admin`, order, adminInfo);
    } catch (error) {
      console.error(`${logLabel} admin copy failed for ${order.txnid}:`, error);
    }
  }

  return customerInfo.accepted.some(
    (email) => email.toLowerCase() === order.customerEmail.toLowerCase()
  );
}

export async function sendSubscriptionConfirmation(order, subscription) {
  const transporter = createTransporter();
  if (!transporter) {
    console.warn("Mail is not configured. Skipping subscription email.");
    return false;
  }

  const endsAt = subscription.endsAt.toLocaleDateString("en-IN", {
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  return sendCustomerAndAdminCopies(transporter, order, {
    logLabel: "Subscription confirmation",
    from: config.mail.from,
    replyTo: config.mail.replyTo,
    subject: "Rent Management Software Subscription Confirmed",
    text: [
      `Hello ${order.customerName},`,
      "",
      "Your Rent Management Software subscription is confirmed.",
      `Business: ${order.businessName}`,
      `Plan: ${order.planYears} year(s)`,
      `Service validity: ${order.serviceMonths} months`,
      `Valid until: ${endsAt}`,
      `Amount paid: Rs. ${order.amount.toLocaleString("en-IN")}`,
      `Transaction ID: ${order.txnid}`,
      "",
      "Our team will contact you for setup and onboarding.",
      "",
      "Regards,",
      "P & N Mutke Infotech"
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#161616">
        <h2>Subscription Confirmed</h2>
        <p>Hello ${escapeHtml(order.customerName)},</p>
        <p>Thank you for purchasing the Rent Management Software subscription.</p>
        <table cellpadding="8" cellspacing="0" style="border-collapse:collapse">
          <tr><td><strong>Business</strong></td><td>${escapeHtml(order.businessName)}</td></tr>
          <tr><td><strong>Plan</strong></td><td>${order.planYears} year(s)</td></tr>
          <tr><td><strong>Beds</strong></td><td>${order.bedCount}</td></tr>
          <tr><td><strong>Shops</strong></td><td>${order.shopCount}</td></tr>
          <tr><td><strong>Paid Duration</strong></td><td>${order.paidMonths} months</td></tr>
          <tr><td><strong>Service Validity</strong></td><td>${order.serviceMonths} months</td></tr>
          <tr><td><strong>Valid Until</strong></td><td>${endsAt}</td></tr>
          <tr><td><strong>Amount Paid</strong></td><td>Rs. ${order.amount.toLocaleString("en-IN")}</td></tr>
          <tr><td><strong>Transaction ID</strong></td><td>${order.txnid}</td></tr>
        </table>
        <p>Our team will contact you for setup and onboarding.</p>
        <p>Regards,<br>P & N Mutke Infotech</p>
      </div>
    `
  });
}

export async function sendPaymentNotCompleted(order) {
  const transporter = createTransporter();
  if (!transporter) {
    console.warn("Mail is not configured. Skipping unsuccessful payment email.");
    return false;
  }

  return sendCustomerAndAdminCopies(transporter, order, {
    logLabel: "Payment failure email",
    from: config.mail.from,
    replyTo: config.mail.replyTo,
    subject: "Rent Management Software Payment Not Completed",
    text: [
      `Hello ${order.customerName},`,
      "",
      "Your payment for the Rent Management Software subscription was cancelled or could not be completed.",
      `Business: ${order.businessName}`,
      `Amount: Rs. ${order.amount.toLocaleString("en-IN")}`,
      `Transaction ID: ${order.txnid}`,
      "",
      "No subscription has been activated and no successful payment has been recorded.",
      "You can retry the payment from our checkout page or reply to this email for assistance.",
      "",
      "Regards,",
      "P & N Mutke Infotech"
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#161616">
        <h2>Payment Not Completed</h2>
        <p>Hello ${escapeHtml(order.customerName)},</p>
        <p>Your payment for the Rent Management Software subscription was cancelled or could not be completed.</p>
        <table cellpadding="8" cellspacing="0" style="border-collapse:collapse">
          <tr><td><strong>Business</strong></td><td>${escapeHtml(order.businessName)}</td></tr>
          <tr><td><strong>Amount</strong></td><td>Rs. ${order.amount.toLocaleString("en-IN")}</td></tr>
          <tr><td><strong>Transaction ID</strong></td><td>${escapeHtml(order.txnid)}</td></tr>
        </table>
        <p>No subscription has been activated and no successful payment has been recorded.</p>
        <p>You can retry the payment from our checkout page or reply to this email for assistance.</p>
        <p>Regards,<br>P & N Mutke Infotech</p>
      </div>
    `
  });
}
