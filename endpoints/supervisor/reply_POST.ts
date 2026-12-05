// endpoints/supervisor/reply_POST.ts
//
// A human agent replies directly to the user — the TAKE OVER action. Implicitly
// cancels the agent's pending round (superseding any open ask_supervisor
// question, deleting the unresolved model/tool rows since the last user message)
// and mutes the agent until hand-back. The user sees the reply via their normal
// history polling, tagged with the sender's name. To answer the agent's question
// INSTEAD of taking over, use supervisor/answer.
import { schema, OutputType } from "./reply_POST.schema";
import superjson from "superjson";
import { requireRole } from "../../helpers/requireRole";
import { adminReplyToConversation } from "../../helpers/agentHandoff";

export async function handle(request: Request): Promise<Response> {
  try {
    const session = await requireRole(request, ["admin"]);
    const input = schema.parse(superjson.parse(await request.text()));
    // Floot user types commonly use displayName; fall back to name.
    const u = session.user as { displayName?: string; name?: string };
    const senderName = u.displayName ?? u.name ?? null;
    await adminReplyToConversation(input.conversationId, input.text, senderName);
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    const status = error instanceof Error && error.name === "ForbiddenError" ? 403 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status },
    );
  }
}
