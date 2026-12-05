// endpoints/chat/conversations_GET.ts
//
// The logged-in user's OWN threads only — scoped by principal, so one staff
// member can never enumerate another's chats (or the owner's).
import { OutputType } from "./conversations_GET.schema";
import superjson from "superjson";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { listConversationsFor } from "../../helpers/agentPrincipalThreads";

export async function handle(request: Request): Promise<Response> {
  try {
    const session = await getServerUserSession(request);
    const userId = String((session.user as { id?: string | number }).id ?? "");
    if (!userId) throw new Error("Session has no user id");
    const output: OutputType = await listConversationsFor({ kind: "user", key: userId });
    return new Response(superjson.stringify(output satisfies OutputType));
  } catch (error) {
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An error occurred" }),
      { status: 400 },
    );
  }
}
