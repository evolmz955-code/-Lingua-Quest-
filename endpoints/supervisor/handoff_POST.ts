// endpoints/supervisor/handoff_POST.ts
//
// Dashboard status control: take over without replying yet ('human' — cancels
// the agent's pending round like supervisor/reply does), close ('closed'), or
// hand the conversation back to the AI ('ai' — injects a [System] context note
// and wakes the agent so it resumes seamlessly).
import { schema, OutputType } from "./handoff_POST.schema";
import superjson from "superjson";
import { requireRole } from "../../helpers/requireRole";
import { setHandoffStatus } from "../../helpers/agentHandoff";

export async function handle(request: Request): Promise<Response> {
  try {
    await requireRole(request, ["admin"]);
    const input = schema.parse(superjson.parse(await request.text()));
    await setHandoffStatus(input.conversationId, input.status);
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    const status = error instanceof Error && error.name === "ForbiddenError" ? 403 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status },
    );
  }
}
