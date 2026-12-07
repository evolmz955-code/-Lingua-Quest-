import "dotenv/config";

import express, { type Request as ExpressRequest, type Response as ExpressResponse } from "express";
import { sql } from "kysely";
import { db } from "../helpers/db";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { handle as login } from "../endpoints/auth/login_with_password_POST";
import { handle as register } from "../endpoints/auth/register_with_password_POST";
import { handle as session } from "../endpoints/auth/session_GET";
import { handle as logout } from "../endpoints/auth/logout_POST";
import { handle as requestPasswordReset } from "../endpoints/auth/request_password_reset_POST";
import { handle as resetPassword } from "../endpoints/auth/reset_password_POST";
import { handle as getVocabulary } from "../endpoints/vocabulary_GET";
import { handle as postVocabulary } from "../endpoints/vocabulary_POST";
import { handle as listChatConversations } from "../endpoints/chat/conversations_GET";
import { handle as getChatHistory } from "../endpoints/chat/history_GET";
import { handle as sendChatMessage } from "../endpoints/chat/send_POST";
import { handle as reviewChat } from "../endpoints/chat/review_POST";
import { handle as translateText } from "../endpoints/language/translate_POST";
import { handle as generateGrammarLesson } from "../endpoints/grammar/generate_POST";
import { handle as importLibraryContent } from "../endpoints/library/import_POST";

type WebHandler = (request: Request) => Promise<Response>;

const required = ["DATABASE_URL", "JWT_SECRET"] as const;
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`${key} is required. Copy .env.example to .env and configure it.`);
  }
}
if ((process.env.JWT_SECRET ?? "").length < 32) {
  throw new Error("JWT_SECRET must contain at least 32 characters.");
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "1" ? 1 : false);

const configuredOrigins = (process.env.CORS_ORIGINS ?? "https://localhost,http://localhost,http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);
const allowedOrigins = new Set(configuredOrigins);

app.use((request, response, next) => {
  const origin = request.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    response.setHeader("Access-Control-Max-Age", "86400");
  }
  if (request.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) {
      response.status(403).end();
      return;
    }
    response.status(204).end();
    return;
  }
  next();
});

app.use((_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
  if (process.env.NODE_ENV === "production" && _request.secure) {
    response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

type RateLimitEntry = { count: number; resetAt: number };
function createRateLimiter(options: {
  bucket: string;
  limit: number;
  windowMs: number;
  message: string;
}) {
  const entries = new Map<string, RateLimitEntry>();
  return (request: ExpressRequest, response: ExpressResponse, next: () => void) => {
    const now = Date.now();
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const key = `${options.bucket}:${ip}`;
    let entry = entries.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + options.windowMs };
      entries.set(key, entry);
    }

    if (entry.count >= options.limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      response.setHeader("Retry-After", String(retryAfter));
      response.setHeader("Cache-Control", "no-store");
      response.status(429).json({ error: options.message });
      return;
    }

    entry.count += 1;
    if (entries.size > 2000) {
      for (const [entryKey, value] of entries) {
        if (value.resetAt <= now) entries.delete(entryKey);
      }
    }
    next();
  };
}

// In-memory limits protect a single server instance. Multi-instance hosting
// should use a shared rate-limit store (for example Redis).
const apiLimiter = createRateLimiter({
  bucket: "api",
  limit: 180,
  windowMs: 60_000,
  message: "درخواست‌های زیادی در یک دقیقه ارسال شده است. کمی بعد دوباره تلاش کن.",
});
const loginLimiter = createRateLimiter({
  bucket: "login",
  limit: 20,
  windowMs: 15 * 60_000,
  message: "تلاش‌های ورود بیش از حد شده است. پانزده دقیقه بعد دوباره تلاش کن.",
});
const registerLimiter = createRateLimiter({
  bucket: "register",
  limit: 8,
  windowMs: 15 * 60_000,
  message: "تعداد درخواست‌های ساخت حساب زیاد است. کمی بعد دوباره تلاش کن.",
});
const resetRequestLimiter = createRateLimiter({
  bucket: "password-reset-request",
  limit: 4,
  windowMs: 15 * 60_000,
  message: "درخواست‌های بازیابی رمز زیاد شده است. کمی بعد دوباره تلاش کن.",
});
const resetVerifyLimiter = createRateLimiter({
  bucket: "password-reset-verify",
  limit: 10,
  windowMs: 15 * 60_000,
  message: "تعداد تلاش‌های واردکردن کد زیاد شده است. کمی بعد دوباره تلاش کن.",
});
const aiLimiter = createRateLimiter({
  bucket: "ai",
  limit: 30,
  windowMs: 60_000,
  message: "برای جلوگیری از مصرف ناخواستهٔ اعتبار، کمی صبر کن و دوباره تلاش کن.",
});

app.use("/_api", apiLimiter);

// The existing handlers consume the original request body through Request.text().
app.use(express.raw({ type: "*/*", limit: "20mb" }));

function toWebRequest(request: ExpressRequest): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (
      value === undefined
      || name === "host"
      || name === "connection"
      || name === "content-length"
      || name === "transfer-encoding"
      || name === "accept-encoding"
    ) continue;
    headers.set(name, Array.isArray(value) ? value.join(", ") : String(value));
  }

  const method = request.method.toUpperCase();
  const init: RequestInit = { method, headers };
  if (method !== "GET" && method !== "HEAD") {
    const body = request.body as Buffer | undefined;
    if (body && body.length > 0) {
      // The standalone handlers migrated here accept JSON or SuperJSON text.
      init.body = body.toString("utf8");
    }
  }

  const origin = `${request.protocol}://${request.get("host") || "localhost"}`;
  return new Request(new URL(request.originalUrl, origin), init);
}

function bridge(handler: WebHandler) {
  return async (request: ExpressRequest, response: ExpressResponse) => {
    try {
      const webResponse = await handler(toWebRequest(request));
      webResponse.headers.forEach((value, name) => {
        if (name.toLowerCase() !== "set-cookie") response.setHeader(name, value);
      });
      const cookie = webResponse.headers.get("set-cookie");
      if (cookie) response.setHeader("Set-Cookie", cookie);
      // Never cache authenticated or user-specific API responses.
      response.setHeader("Cache-Control", "no-store");
      const bytes = Buffer.from(await webResponse.arrayBuffer());
      response.status(webResponse.status).send(bytes);
    } catch (error) {
      console.error("API handler failed:", error);
      if (!response.headersSent) {
        response.status(500).json({ error: "Internal server error" });
      }
    }
  };
}


// A readiness probe that confirms the PostgreSQL connection without exposing data.
app.get("/healthz", async (_request, response) => {
  try {
    await sql`SELECT 1`.execute(db);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json({ status: "ok", database: "reachable" });
  } catch {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Cache-Control", "no-store");
    response.status(503).json({ status: "degraded", database: "unavailable" });
  }
});

// Register method-aware handlers so the same vocabulary path supports GET and POST.
app.get("/_api/auth/session", bridge(session));
app.get("/_api/vocabulary", bridge(getVocabulary));
app.post("/_api/auth/login_with_password", loginLimiter, bridge(login));
app.post("/_api/auth/register_with_password", registerLimiter, bridge(register));
app.post("/_api/auth/logout", bridge(logout));
app.post("/_api/auth/request_password_reset", resetRequestLimiter, bridge(requestPasswordReset));
app.post("/_api/auth/reset_password", resetVerifyLimiter, bridge(resetPassword));
app.post("/_api/vocabulary", bridge(postVocabulary));
app.get("/_api/chat/conversations", bridge(listChatConversations));
app.get("/_api/chat/history", bridge(getChatHistory));
app.post("/_api/chat/send", aiLimiter, bridge(sendChatMessage));
app.post("/_api/chat/review", aiLimiter, bridge(reviewChat));
app.post("/_api/language/translate", aiLimiter, bridge(translateText));
app.post("/_api/grammar/generate", aiLimiter, bridge(generateGrammarLesson));
app.post("/_api/library/import", aiLimiter, bridge(importLibraryContent));

app.use("/_api", (_request, response) => {
  response.status(501).json({
    error: "This feature is not yet migrated from Floot to the standalone backend.",
  });
});

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(currentDir, "../dist");
app.use(express.static(distDir, { index: false }));

app.use((request, response, next) => {
  if (request.method !== "GET") return next();
  response.sendFile(path.join(distDir, "index.html"), error => {
    if (error) next(error);
  });
});

const port = Number(process.env.PORT || 3001);
app.listen(port, "0.0.0.0", () => {
  console.log(`Lingua Quest API and web server listening on port ${port}`);
});
