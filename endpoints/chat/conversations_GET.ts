import superjson from "superjson";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import type { OutputType } from "./conversations_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    const rows = await db.selectFrom("chatConversations")
      .select(["id", "title", "status", "createdAt", "updatedAt"])
      .where("userId", "=", user.id)
      .orderBy("updatedAt", "desc")
      .limit(50)
      .execute();

    const conversations: OutputType = rows.map(row => ({
      id: row.id,
      title: row.title,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));

    return new Response(superjson.stringify(conversations), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    const status = error instanceof NotAuthenticatedError ? 401 : 500;
    return new Response(superjson.stringify({
      error: status === 401 ? "Not authenticated" : "Could not load conversations.",
    }), { status, headers: { "Content-Type": "application/json" } });
  }
}
