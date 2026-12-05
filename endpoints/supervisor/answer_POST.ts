// endpoints/supervisor/answer_POST.ts
//
// The supervisor types an answer in the dashboard; this delivers it. A live answer
// resumes the halted conversation (the answer becomes the ask_supervisor tool
// result); an answer arriving after the 30-min timeout is injected as a [System]
// message instead. Privileged — requireRole, same role list as questions_GET.
import { schema, OutputType } from "./answer_POST.schema";
import superjson from "superjson";
import { requireRole } from "../../helpers/requireRole";
import { answerSupervisorQuestion } from "../../helpers/agentSupervisor";

export async function handle(request: Request): Promise<Response> {
  try {
    await requireRole(request, ["admin"]);
    const input = schema.parse(superjson.parse(await request.text()));
    const result = await answerSupervisorQuestion(input.questionId, input.answer);
    if (!result.ok) {
      return new Response(superjson.stringify({ error: result.message }), { status: 409 });
    }
    return new Response(superjson.stringify(result satisfies OutputType));
  } catch (error) {
    const status = error instanceof Error && error.name === "ForbiddenError" ? 403 : 400;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status },
    );
  }
}
