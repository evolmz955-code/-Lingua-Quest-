// endpoints/chat/history_GET.ts
//
// Display-safe, principal-scoped history for the logged-in chat UI. Returns only
// user/model text (no tool calls, no thinking, no internal plumbing rows) plus
// the conversation status for a typing indicator. Supports sinceId polling; for
// live updates prefer floot-realtime, but grant conversation channels per-owned-
// conversation — NOT the blanket conversation:* grant (see this skill's setup).
import { OutputType } from "./history_GET.schema";
import superjson from "superjson";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { getDisplayMessagesFor, ConversationAccessError } from "../../helpers/agentPrincipalThreads";

export async function handle(request: Request): Promise<Response> {
  try {
    const session = await getServerUserSession(request);
    const userId = String((session.user as { id?: string | number }).id ?? "");
    if (!userId) throw new Error("Session has no user id");

    const url = new URL(request.url);
    const conversationId = Number(url.searchParams.get("conversationId"));
    const sinceId = Number(url.searchParams.get("sinceId") ?? 0);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      throw new Error("conversationId is required");
    }

    const output: OutputType = await getDisplayMessagesFor(
      { kind: "user", key: userId },
      conversationId,
      Number.isInteger(sinceId) && sinceId > 0 ? sinceId : 0,
    );
    return new Response(superjson.stringify(output satisfies OutputType));
  } catch (error) {
    const status = error instanceof ConversationAccessError ? 404 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status },
    );
  }
}
