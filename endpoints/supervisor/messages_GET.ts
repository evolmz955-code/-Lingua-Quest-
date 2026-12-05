// endpoints/supervisor/messages_GET.ts
//
// The supervisor's view of any principal conversation (role-gated, NOT
// principal-scoped). Uses the same display-safe filter as the user-facing
// history — supervisors see the conversation as the user sees it, plus sender
// tags. For the raw trace (tool calls, thinking), use the owner's internal UI.
import { OutputType } from "./messages_GET.schema";
import superjson from "superjson";
import { requireRole } from "../../helpers/requireRole";
import { queryDisplayMessages } from "../../helpers/agentPrincipalThreads";

export async function handle(request: Request): Promise<Response> {
  try {
    await requireRole(request, ["admin"]);
    const url = new URL(request.url);
    const conversationId = Number(url.searchParams.get("conversationId"));
    const sinceId = Number(url.searchParams.get("sinceId") ?? 0);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      throw new Error("conversationId is required");
    }
    const output: OutputType = await queryDisplayMessages(
      conversationId,
      Number.isInteger(sinceId) && sinceId > 0 ? sinceId : 0,
    );
    return new Response(superjson.stringify(output satisfies OutputType));
  } catch (error) {
    const status = error instanceof Error && error.name === "ForbiddenError" ? 403 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status },
    );
  }
}
