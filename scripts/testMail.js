import { config } from "../src/config.js";
import { verifyMailConfiguration } from "../src/services/mailer.js";
import nodemailer from "nodemailer";

await verifyMailConfiguration();

const recipient = process.env.MAIL_TEST_TO || config.mail.user;
const transporter = nodemailer.createTransport({
  host: config.mail.host,
  port: config.mail.port,
  secure: config.mail.secure,
  auth: {
    user: config.mail.user,
    pass: config.mail.pass
  }
});

const info = await transporter.sendMail({
  from: config.mail.from,
  replyTo: config.mail.replyTo,
  to: recipient,
  subject: "PNM Payment Email Test",
  text: "SMTP is configured correctly for PNM payment notifications."
});

console.log(`Test email submitted to ${recipient}.`);
console.log(`Message ID: ${info.messageId}`);
console.log(`Accepted: ${info.accepted.join(", ") || "none"}`);
console.log(`Rejected: ${info.rejected.join(", ") || "none"}`);
console.log(`SMTP response: ${info.response || "none"}`);
