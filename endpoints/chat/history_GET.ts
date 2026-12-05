import superjson from "superjson";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import type { OutputType } from "./history_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    const url = new URL(request.url);
    const conversationId = Number(url.searchParams.get("conversationId"));
    const sinceIdValue = Number(url.searchParams.get("sinceId") || 0);

    if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
      return new Response(superjson.stringify({ error: "conversationId is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const conversation = await db.selectFrom("chatConversations")
      .select("id")
      .where("id", "=", conversationId)
      .where("userId", "=", user.id)
      .executeTakeFirst();

    if (!conversation) {
      return new Response(superjson.stringify({ error: "Conversation not found." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    let query = db.selectFrom("chatMessages")
      .select(["id", "role", "text", "createdAt"])
      .where("conversationId", "=", conversationId)
      .where("userId", "=", user.id);

    if (Number.isSafeInteger(sinceIdValue) && sinceIdValue > 0) {
      query = query.where("id", ">", sinceIdValue);
    }

    const rows = await query.orderBy("id", "asc").limit(100).execute();
    const output: OutputType = {
      status: "completed",
      handoffStatus: "ai",
      messages: rows.map(row => ({
        id: row.id,
        sender: row.role === "user" ? "user" : "assistant",
        senderName: null,
        text: row.text,
        attachments: [],
        createdAt: row.createdAt,
      })),
    };

    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    const status = error instanceof NotAuthenticatedError ? 401 : 500;
    return new Response(superjson.stringify({
      error: status === 401 ? "Not authenticated" : "Could not load chat history.",
    }), { status, headers: { "Content-Type": "application/json" } });
  }
}
