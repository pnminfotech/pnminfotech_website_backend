import dotenv from "dotenv";

dotenv.config();

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function commaSeparated(name, fallback = "") {
  return String(process.env[name] || fallback)
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function requireHttps(name, value) {
  if (process.env.NODE_ENV === "production" && !value.startsWith("https://")) {
    throw new Error(`${name} must use HTTPS in production.`);
  }
  return value.replace(/\/$/, "");
}

const nodeEnv = process.env.NODE_ENV || "development";
const appBaseUrl = requireHttps(
  "APP_BASE_URL",
  process.env.APP_BASE_URL || "http://localhost:5000"
);
const frontendBaseUrl = requireHttps(
  "FRONTEND_BASE_URL",
  process.env.FRONTEND_BASE_URL || "http://localhost:5000"
);
const paymentRedirectBaseUrl = requireHttps(
  "PHONEPE_REDIRECT_BASE_URL",
  process.env.PHONEPE_REDIRECT_BASE_URL || appBaseUrl
);
const corsOrigins = commaSeparated("CORS_ORIGIN", "http://localhost:5000");
const serveStaticSite = process.env.SERVE_STATIC_SITE !== "false";
const maxPurchaseAmount = Number(process.env.MAX_PURCHASE_AMOUNT || 10000000);

if (nodeEnv === "production" && corsOrigins.includes("*")) {
  throw new Error("CORS_ORIGIN cannot be '*' in production.");
}

if (nodeEnv === "production" && serveStaticSite) {
  throw new Error("SERVE_STATIC_SITE must be false when the frontend is hosted separately.");
}

export const config = {
  host: process.env.HOST || "127.0.0.1",
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  appBaseUrl,
  frontendBaseUrl,
  paymentRedirectBaseUrl,
  corsOrigins,
  serveStaticSite,
  trustProxy: Number(process.env.TRUST_PROXY || (nodeEnv === "production" ? 1 : 0)),
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || "32kb",
  purchase: {
    maxUnits: Number(process.env.MAX_PURCHASE_UNITS || 100000),
    maxAmount: maxPurchaseAmount
  },
  testPayment: {
    enabled: process.env.PAYMENT_TEST_ENABLED !== "false",
    accessCode: process.env.PAYMENT_TEST_ACCESS_CODE || "",
    maxAmount: Number(process.env.PAYMENT_TEST_MAX_AMOUNT || 1000)
  },
  mongodbUri: required("MONGODB_URI"),
  phonepe: {
    env: process.env.PHONEPE_ENV || "sandbox",
    clientId: required("PHONEPE_CLIENT_ID"),
    clientSecret: required("PHONEPE_CLIENT_SECRET"),
    clientVersion: required("PHONEPE_CLIENT_VERSION"),
    authUrl: process.env.PHONEPE_AUTH_URL || "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token",
    payUrl: process.env.PHONEPE_PAY_URL || "https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/pay",
    statusBaseUrl: process.env.PHONEPE_STATUS_BASE_URL || "https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/order",
    webhookUsername: required("PHONEPE_WEBHOOK_USERNAME"),
    webhookPassword: required("PHONEPE_WEBHOOK_PASSWORD")
  },
  mail: {
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT || 465),
    secure: process.env.MAIL_SECURE !== "false",
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    replyTo: process.env.MAIL_REPLY_TO || process.env.MAIL_USER,
    adminTo: process.env.MAIL_ADMIN_TO || ""
  }
};
