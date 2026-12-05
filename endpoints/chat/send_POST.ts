// endpoints/chat/send_POST.ts
//
// Chat entry for LOGGED-IN non-owner users (the internal staff / member surface —
// e.g. a wiki chatbot every employee can use). The principal is the app session
// user; the thread is created with surface 'staff', so the agent runs with the
// staff allowlist + persona from helpers/agentSurfaces. The owner's own
// full-power threads keep using the core messages/send endpoint — do NOT point
// the admin UI here unless you want admins narrowed too.
import { schema, OutputType } from "./send_POST.schema";
import superjson from "superjson";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { agentCore } from "../../helpers/agentCore";
import { sql } from "../../helpers/agentSql";
import { notifyConversation } from "../../helpers/realtimePublish";
import { getHandoffGate, recordUserMessageWithoutAgent } from "../../helpers/agentHandoff";
import { resolveAttachmentRefs, appendPdfLines } from "../../helpers/agentAttachments";
import {
  createConversationFor,
  findOrCreateConversationFor,
  assertConversationOwnedBy,
  ConversationAccessError,
  type ThreadPrincipal,
} from "../../helpers/agentPrincipalThreads";

export async function handle(request: Request): Promise<Response> {
  try {
    const session = await getServerUserSession(request);
    const userId = String((session.user as { id?: string | number }).id ?? "");
    if (!userId) throw new Error("Session has no user id");
    const principal: ThreadPrincipal = { kind: "user", key: userId };

    const input = schema.parse(superjson.parse(await request.text()));

    // Protect the owner's AI-credit budget from accidental rapid repeats.
    // Count both persisted and queued user messages across this principal's threads.
    const recent = await sql<{ count: number }[]>`
      SELECT (
        (SELECT COUNT(*) FROM agent_messages m JOIN agent_conversations c ON c.id = m.conversation_id
          WHERE c.principal_kind = 'user' AND c.principal_key = ${userId}
            AND m.role = 'user' AND m.created_at > NOW() - INTERVAL '1 minute')
        +
        (SELECT COUNT(*) FROM agent_message_queue q JOIN agent_conversations c ON c.id = q.conversation_id
          WHERE c.principal_kind = 'user' AND c.principal_key = ${userId}
            AND q.role = 'user' AND q.created_at > NOW() - INTERVAL '1 minute')
      )::int AS count`;
    if (Number(recent[0]?.count ?? 0) >= 12) {
      return new Response(superjson.stringify({ error: "برای جلوگیری از مصرف ناخواستهٔ اعتبار، کمی صبر کن و دوباره پیام بده." }), {
        status: 429,
        headers: { "Retry-After": "60" },
      });
    }

    let conversationId = input.conversationId;
    if (conversationId) {
      await assertConversationOwnedBy(principal, conversationId); // never trust the id alone
    } else {
      // Floot user types commonly use displayName; fall back to name.
      const u = session.user as { displayName?: string; name?: string };
      const name = u.displayName ?? u.name;
      const title = name ? `Chat: ${name}` : null;
      conversationId = input.newConversation
        ? await createConversationFor(principal, "staff", title)
        : await findOrCreateConversationFor(principal, "staff", title);
    }

    // Attachments: refs from chat/upload, ownership-checked; read URLs derived
    // server-side. PDFs become [PDF n: url] text lines for the view_pdf tool.
    let text = input.text;
    let imageUrls: string[] | undefined;
    let metadata: Record<string, unknown> | undefined;
    if (input.attachments?.length) {
      const r = await resolveAttachmentRefs(principal, input.attachments);
      if (!r.ok) {
        return new Response(superjson.stringify({ error: r.error }), { status: 400 });
      }
      text = appendPdfLines(text, r.resolved.pdfUrls);
      imageUrls = r.resolved.imageUrls.length ? r.resolved.imageUrls : undefined;
      metadata = { privateFiles: r.resolved.privateFiles };
    }

    // Handoff gate: while a human is handling, messages are recorded + shown to
    // the human but do NOT wake the agent. Closed rejects.
    const gate = await getHandoffGate(conversationId);
    if (gate === "closed") {
      return new Response(
        superjson.stringify({ error: "This conversation has been closed." }),
        { status: 409 },
      );
    }
    if (gate === "record_only") {
      await recordUserMessageWithoutAgent(conversationId, text, { imageUrls, metadata });
    } else {
      await agentCore.enqueueUserMessage(conversationId, text, { imageUrls, metadata });
    }
    await notifyConversation(conversationId);
    return new Response(superjson.stringify({ conversationId } satisfies OutputType));
  } catch (error) {
    const status = error instanceof ConversationAccessError ? 404 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status },
    );
  }
}
