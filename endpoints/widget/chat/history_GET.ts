// endpoints/widget/chat/history_GET.ts
//
// PUBLIC display-safe history for the widget UI, scoped to the verified widget
// principal. Same display filter as the internal chat (user/model text only —
// tool calls, thinking, supervisor questions and cross-thread steering never
// reach an end-user). Widget users have no realtime token path — the widget
// polls with sinceId (2-5s while open is fine; responses are tiny after the
// first fetch) and uses status for the typing indicator.
import { OutputType } from "./history_GET.schema";
import superjson from "superjson";
import { getWidgetPrincipal, NotAuthenticatedWidgetError } from "../../../helpers/widgetSession";
import { handleWidgetCors } from "../../../helpers/widgetCors";
import { getDisplayMessagesFor, ConversationAccessError } from "../../../helpers/agentPrincipalThreads";

// Lets a cross-origin embed's preflight (OPTIONS) reach handleWidgetCors below;
// without it the platform answers every OPTIONS itself, with no CORS headers.
export const flootPreflight = true;

export async function handle(request: Request): Promise<Response> {
  const { headers, early } = handleWidgetCors(request);
  if (early) return early;
  try {
    const widget = await getWidgetPrincipal(request);

    const url = new URL(request.url);
    const conversationId = Number(url.searchParams.get("conversationId"));
    const sinceId = Number(url.searchParams.get("sinceId") ?? 0);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      throw new Error("conversationId is required");
    }

    const output: OutputType = await getDisplayMessagesFor(
      { kind: "widget", key: widget.key },
      conversationId,
      Number.isInteger(sinceId) && sinceId > 0 ? sinceId : 0,
    );
    return new Response(superjson.stringify(output satisfies OutputType), { headers });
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
