// endpoints/supervisor/conversations_GET.ts
//
// The supervisor dashboard list: every principal-owned conversation (staff +
// widget threads), escalations first. Owner threads (principal_kind IS NULL) are
// excluded — this is the customer/staff side, not the owner's own workspace.
// Live-update via the "handoff-requests" invalidate channel.
import { OutputType } from "./conversations_GET.schema";
import superjson from "superjson";
import { requireRole } from "../../helpers/requireRole";
import { sql } from "../../helpers/agentSql";

export async function handle(request: Request): Promise<Response> {
  try {
    await requireRole(request, ["admin"]);
    const rows = await sql<{
      id: number; title: string | null; surface: string | null; handoff_status: string | null;
      status: string; updated_at: Date; pending_questions: number; latest_question: string | null;
    }[]>`
      SELECT c.id, c.title, c.surface, c.handoff_status, c.status, c.updated_at,
        (SELECT COUNT(*) FROM agent_pending_approvals p
          WHERE p.conversation_id = c.id AND p.status = 'pending' AND p.tool_name = 'ask_supervisor')::int
          AS pending_questions,
        (SELECT p.tool_args->>'question' FROM agent_pending_approvals p
          WHERE p.conversation_id = c.id AND p.status = 'pending' AND p.tool_name = 'ask_supervisor'
          ORDER BY p.id DESC LIMIT 1) AS latest_question
      FROM agent_conversations c
      WHERE c.principal_kind IS NOT NULL
      ORDER BY pending_questions DESC, c.updated_at DESC
      LIMIT 200`;
    const output: OutputType = rows.map((r) => ({
      id: r.id,
      title: r.title,
      surface: r.surface ?? "external",
      handoffStatus: r.handoff_status ?? "ai",
      pendingQuestions: r.pending_questions ?? 0,
      latestQuestion: r.latest_question,
      status: r.status,
      updatedAt: r.updated_at instanceof Date ? r.updated_at : new Date(r.updated_at),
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
