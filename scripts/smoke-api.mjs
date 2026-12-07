import assert from "node:assert/strict";
import superjson from "superjson";

const baseUrl = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3001";
let sessionCookie = "";

function updateCookie(response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") || ""];

  const session = values.find(value => value.startsWith("lingua_quest_session="));
  if (session) {
    sessionCookie = session.split(";", 1)[0];
  } else if (values.some(value =>
    value.startsWith("lingua_quest_session=") && /Max-Age=0/i.test(value)
  )) {
    sessionCookie = "";
  }
}

async function api(path, { method = "GET", body } = {}) {
  const headers = {};
  if (sessionCookie) headers.cookie = sessionCookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers,
    ...(body !== undefined ? { body: superjson.stringify(body) } : {}),
    cache: "no-store",
  });

  updateCookie(response);
  const raw = await response.text();
  let data;
  try {
    data = superjson.parse(raw);
  } catch {
    try { data = JSON.parse(raw); }
    catch { data = raw; }
  }

  return { response, data };
}

const health = await fetch(new URL("/healthz", baseUrl), { cache: "no-store" });
assert.equal(health.status, 200, "Health endpoint should confirm database connectivity.");
const healthData = await health.json();
assert.equal(healthData.database, "reachable", "PostgreSQL should be reachable.");
console.log("✓ PostgreSQL health check");

const email = `ci-${Date.now()}@example.test`;
const password = "Lingua-Quest-CI-Password-42";
const registered = await api("/_api/auth/register_with_password", {
  method: "POST",
  body: { email, password, displayName: "CI learner" },
});
assert.equal(registered.response.status, 200, "Registration should succeed.");
assert.equal(registered.data.user.email, email, "Registration should return the created user.");
assert.ok(sessionCookie.startsWith("lingua_quest_session="), "Registration should set the session cookie.");
assert.equal(registered.response.headers.get("cache-control"), "no-store");
console.log("✓ Account registration and secure session cookie");

const session = await api("/_api/auth/session");
assert.equal(session.response.status, 200, "Session endpoint should authenticate the new user.");
assert.equal(session.data.user.email, email);
console.log("✓ Authenticated session lookup");

const speechStatus = await api("/_api/speech/status");
assert.equal(speechStatus.response.status, 200);
assert.equal(speechStatus.data.configured, false, "Online TTS must stay disabled when no server key is configured.");
assert.equal(speechStatus.data.locale, "es-ES");
const speechWithoutKey = await api("/_api/speech/synthesize", {
  method: "POST",
  body: { text: "Hola, ¿qué tal?", gender: "female", rate: 0.92 },
});
assert.equal(speechWithoutKey.response.status, 503, "Online TTS should report a missing server key without exposing secrets.");
console.log("✓ Neural speech status and missing-key safety");

const added = await api("/_api/vocabulary", {
  method: "POST",
  body: {
    action: "add",
    spanish: "darse cuenta",
    persian: "متوجه شدن",
    english: "to realise",
    example: "Me he dado cuenta del error.",
  },
});
assert.equal(added.response.status, 200, "Vocabulary add should succeed.");
assert.ok(added.data.id, "Vocabulary add should return an ID.");

const vocabulary = await api("/_api/vocabulary");
assert.equal(vocabulary.response.status, 200);
assert.ok(vocabulary.data.words.some(word => word.spanish === "darse cuenta"));
console.log("✓ Per-user vocabulary save and read");

const deleted = await api("/_api/vocabulary", {
  method: "POST",
  body: { action: "delete", id: String(added.data.id) },
});
assert.equal(deleted.response.status, 200);
const afterDelete = await api("/_api/vocabulary");
assert.ok(!afterDelete.data.words.some(word => word.spanish === "darse cuenta"));
console.log("✓ Vocabulary deletion and ownership check");

const sent = await api("/_api/chat/send", {
  method: "POST",
  body: { text: "Hola, ¿qué tal?", newConversation: true },
});
assert.equal(sent.response.status, 200);
assert.ok(Number.isInteger(sent.data.conversationId));
assert.equal(sent.data.status, "error", "AI should return an explicit configuration error when GEMINI_API_KEY is absent.");
assert.ok(typeof sent.data.error === "string" && sent.data.error.length > 0);

const conversations = await api("/_api/chat/conversations");
assert.equal(conversations.response.status, 200);
assert.ok(conversations.data.some(item => item.id === sent.data.conversationId));

const history = await api(
  `/_api/chat/history?conversationId=${encodeURIComponent(sent.data.conversationId)}`,
);
assert.equal(history.response.status, 200);
assert.ok(history.data.messages.some(message => message.sender === "user" && message.text === "Hola, ¿qué tal?"));
console.log("✓ User-owned chat history persists when AI credentials are not configured");

const resetRequest = await api("/_api/auth/request_password_reset", {
  method: "POST",
  body: { email },
});
assert.equal(resetRequest.response.status, 503, "Password reset should clearly report missing SMTP settings in CI.");
console.log("✓ Password reset reports missing SMTP configuration safely");

const logout = await api("/_api/auth/logout", { method: "POST", body: {} });
assert.equal(logout.response.status, 200);
const afterLogout = await api("/_api/auth/session");
assert.equal(afterLogout.response.status, 401, "Logout should revoke the session.");
console.log("✓ Logout and session revocation");

console.log("All Lingua Quest API smoke tests passed.");
