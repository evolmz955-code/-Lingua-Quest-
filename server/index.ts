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
app.set("trust proxy", 1);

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
    response.status(200).json({ status: "ok", database: "reachable" });
  } catch {
    response.status(503).json({ status: "degraded", database: "unavailable" });
  }
});

// Register method-aware handlers so the same vocabulary path supports GET and POST.
app.get("/_api/auth/session", bridge(session));
app.get("/_api/vocabulary", bridge(getVocabulary));
app.post("/_api/auth/login_with_password", bridge(login));
app.post("/_api/auth/register_with_password", bridge(register));
app.post("/_api/auth/logout", bridge(logout));
app.post("/_api/auth/request_password_reset", bridge(requestPasswordReset));
app.post("/_api/auth/reset_password", bridge(resetPassword));
app.post("/_api/vocabulary", bridge(postVocabulary));
app.get("/_api/chat/conversations", bridge(listChatConversations));
app.get("/_api/chat/history", bridge(getChatHistory));
app.post("/_api/chat/send", bridge(sendChatMessage));
app.post("/_api/chat/review", bridge(reviewChat));
app.post("/_api/language/translate", bridge(translateText));
app.post("/_api/grammar/generate", bridge(generateGrammarLesson));
app.post("/_api/library/import", bridge(importLibraryContent));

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
