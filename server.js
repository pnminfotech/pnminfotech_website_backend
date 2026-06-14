import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import path from "path";
import mongoose from "mongoose";
import { fileURLToPath } from "url";
import { config } from "./src/config.js";
import { connectDb } from "./src/db.js";
import { subscriptionsRouter } from "./src/routes/subscriptions.js";
import { phonepeRouter } from "./src/routes/phonepeCallbacks.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const staticRoot = path.resolve(__dirname, "..");

const app = express();

app.disable("x-powered-by");
if (config.trustProxy) {
  app.set("trust proxy", config.trustProxy);
}

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: false
}));

app.use(cors({
  origin(origin, callback) {
    if (!origin || config.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    const error = new Error("Origin not allowed by CORS.");
    error.status = 403;
    return callback(error);
  },
  credentials: false,
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 86400
}));

app.use(express.urlencoded({ extended: false, limit: config.jsonBodyLimit }));
app.use(express.json({ limit: config.jsonBodyLimit, strict: true }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many checkout attempts. Please try again later." }
});

const callbackLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

app.use("/api", apiLimiter);
app.use("/api/subscriptions", checkoutLimiter, subscriptionsRouter);
app.use("/api/phonepe", callbackLimiter, phonepeRouter);

app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "pnm-rent-management-backend" });
});

if (config.serveStaticSite) {
  app.use("/backend", (req, res) => {
    res.status(404).send("Not found");
  });
  app.use(express.static(staticRoot));
  app.get("*", (req, res) => {
    res.sendFile(path.join(staticRoot, "index.html"));
  });
}

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }
  console.error("Request failed:", error.message);
  return res.status(error.status || 500).json({
    message: config.nodeEnv === "production"
      ? "Unable to process the request."
      : error.message
  });
});

await connectDb();

const server = app.listen(config.port, config.host, () => {
  console.log(`Backend running on ${config.host}:${config.port}`);
});

server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.keepAliveTimeout = 5000;

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down.`);
  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
