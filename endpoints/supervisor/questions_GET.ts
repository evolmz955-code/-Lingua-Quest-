// endpoints/supervisor/questions_GET.ts
//
// The supervisor inbox: every ask_supervisor question, pending first. Privileged —
// gate with requireRole (adjust the role list to your app's role names). Wire the
// UI with floot-realtime on the "supervisor-questions" invalidate channel so a new
// question appears without polling.
import { OutputType } from "./questions_GET.schema";
import superjson from "superjson";
import { requireRole } from "../../helpers/requireRole";
import { sql } from "../../helpers/agentSql";

export async function handle(request: Request): Promise<Response> {
  try {
    await requireRole(request, ["admin"]);
    const rows = await sql<{
      id: number; conversation_id: number; conversation_title: string | null;
      tool_args: any; status: string; result: string | null;
      created_at: Date; completed_at: Date | null;
    }[]>`
      SELECT a.id, a.conversation_id, c.title AS conversation_title,
             a.tool_args, a.status, a.result, a.created_at, a.completed_at
      FROM agent_pending_approvals a
      LEFT JOIN agent_conversations c ON c.id = a.conversation_id
      WHERE a.tool_name = 'ask_supervisor'
      ORDER BY (a.status = 'pending') DESC, a.created_at DESC
      LIMIT 200`;
    const output: OutputType = rows.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      conversationTitle: r.conversation_title,
      question: String(r.tool_args?.question ?? ""),
      status: r.status,
      // A timed_out row's result is the auto-generated timeout text, not a human
      // answer — surface the answer only once a supervisor actually typed one.
      answer: r.status === "answered" ? r.result : null,
      createdAt: r.created_at instanceof Date ? r.created_at : new Date(r.created_at),
      answeredAt: r.completed_at
        ? (r.completed_at instanceof Date ? r.completed_at : new Date(r.completed_at))
        : null,
    }));
    return new Response(superjson.stringify(output satisfies OutputType));
  } catch (error) {
    const status = error instanceof Error && error.name === "ForbiddenError" ? 403 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status },
    );
  }
}
