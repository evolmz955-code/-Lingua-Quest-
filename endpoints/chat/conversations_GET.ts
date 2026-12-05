import superjson from "superjson";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import type { OutputType } from "./conversations_GET.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    const conversations = await db
      .selectFrom("chatConversations")
      .select(["id", "title", "status", "createdAt", "updatedAt"])
      .where("userId", "=", user.id)
      .orderBy("updatedAt", "desc")
      .limit(50)
      .execute();

    return new Response(superjson.stringify(conversations satisfies OutputType), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    const status = error instanceof NotAuthenticatedError ? 401 : 400;
    return new Response(superjson.stringify({
      error: status === 401 ? "برای دیدن مکالمه‌ها وارد حساب شو." : "بارگذاری مکالمه‌ها ناموفق بود.",
    }), { status, headers: { "Content-Type": "application/json" } });
  }
}
