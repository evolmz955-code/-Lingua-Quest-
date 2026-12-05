import superjson from "superjson";
import { db } from "../helpers/db";
import { getServerUserSession } from "../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../helpers/getSetServerSession";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    const words = await db
      .selectFrom("userVocabulary")
      .select(["id", "spanish", "persian", "english", "example", "tag", "createdAt", "nextReviewAt", "intervalDays", "repetitions", "correctCount", "incorrectCount"])
      .where("userId", "=", String(user.id))
      .orderBy("nextReviewAt", "asc")
      .execute();
    return new Response(superjson.stringify({ words }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    const status = error instanceof NotAuthenticatedError ? 401 : 400;
    return new Response(superjson.stringify({ error: status === 401 ? "برای دیدن واژه‌های ذخیره‌شده وارد حساب شو." : "بارگذاری واژه‌ها ناموفق بود." }), { status, headers: { "Content-Type": "application/json" } });
  }
}