// endpoints/widget/chat/send_POST.ts
//
// PUBLIC chat entry for widget end-users. The principal comes from the verified
// widget JWT (getWidgetPrincipal) — never from the request body. Threads are
// created with surface 'external' (the narrowest allowlist + persona). Text only
// by design — widget uploads need their own validation story before you add them.
//
// RATE LIMIT THIS before it reaches the agent: every accepted message is an LLM
// run billed to the workspace owner. Per-IP and per-principal. (Not shipped —
// wire your limiter here, before enqueueUserMessage.)
import { schema, OutputType } from "./send_POST.schema";
import superjson from "superjson";
import { getWidgetPrincipal, NotAuthenticatedWidgetError } from "../../../helpers/widgetSession";
import { handleWidgetCors } from "../../../helpers/widgetCors";
import { agentCore } from "../../../helpers/agentCore";
import { notifyConversation } from "../../../helpers/realtimePublish";
import { getHandoffGate, recordUserMessageWithoutAgent } from "../../../helpers/agentHandoff";
import { resolveAttachmentRefs, appendPdfLines } from "../../../helpers/agentAttachments";
import {
  findOrCreateConversationFor,
  assertConversationOwnedBy,
  ConversationAccessError,
  type ThreadPrincipal,
} from "../../../helpers/agentPrincipalThreads";

// Lets a cross-origin embed's preflight (OPTIONS) reach handleWidgetCors below;
// without it the platform answers every OPTIONS itself, with no CORS headers.
export const flootPreflight = true;

export async function handle(request: Request): Promise<Response> {
  const { headers, early } = handleWidgetCors(request);
  if (early) return early;
  try {
    const widget = await getWidgetPrincipal(request);
    const principal: ThreadPrincipal = { kind: "widget", key: widget.key };

    const input = schema.parse(superjson.parse(await request.text()));

    let conversationId = input.conversationId;
    if (conversationId) {
      await assertConversationOwnedBy(principal, conversationId);
    } else {
      const label = widget.name || (widget.kind === "identified" ? widget.key : widget.key.slice(0, 8));
      conversationId = await findOrCreateConversationFor(principal, "external", `Support: ${label}`);
    }

    // Attachments: refs from widget/chat/upload, ownership-checked; read URLs
    // derived server-side. PDFs become [PDF n: url] lines for the view_pdf tool.
    let text = input.text;
    let imageUrls: string[] | undefined;
    let metadata: Record<string, unknown> | undefined;
    if (input.attachments?.length) {
      const r = await resolveAttachmentRefs(principal, input.attachments);
      if (!r.ok) {
        return new Response(superjson.stringify({ error: r.error }), { status: 400, headers });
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
        { status: 409, headers },
      );
    }
    if (gate === "record_only") {
      await recordUserMessageWithoutAgent(conversationId, text, { imageUrls, metadata });
    } else {
      await agentCore.enqueueUserMessage(conversationId, text, { imageUrls, metadata });
    }
    await notifyConversation(conversationId);
    return new Response(superjson.stringify({ conversationId } satisfies OutputType), { headers });
  } catch (error) {
    const status =
      error instanceof NotAuthenticatedWidgetError ? 401
      : error instanceof ConversationAccessError ? 404
      : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status, headers },
    );
  }
}
