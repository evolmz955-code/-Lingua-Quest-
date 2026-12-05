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

    if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
      return new Response(superjson.stringify({ error: "شناسهٔ مکالمه معتبر نیست." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const conversation = await db
      .selectFrom("chatConversations")
      .select(["id", "status"])
      .where("id", "=", conversationId)
      .where("userId", "=", user.id)
      .executeTakeFirst();

    if (!conversation) {
      return new Response(superjson.stringify({ error: "مکالمه پیدا نشد." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const rows = await db
      .selectFrom("chatMessages")
      .select(["id", "sender", "text", "createdAt"])
      .where("conversationId", "=", conversationId)
      .orderBy("id", "asc")
      .limit(250)
      .execute();

    const output: OutputType = {
      status: conversation.status,
      handoffStatus: "ai",
      messages: rows.map(row => ({
        id: row.id,
        sender: row.sender,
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
    const status = error instanceof NotAuthenticatedError ? 401 : 400;
    return new Response(superjson.stringify({
      error: status === 401 ? "برای دیدن مکالمه وارد حساب شو." : "تاریخچهٔ مکالمه بارگذاری نشد.",
    }), { status, headers: { "Content-Type": "application/json" } });
  }
}
