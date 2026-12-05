import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../helpers/db";
import { getServerUserSession } from "../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../helpers/getSetServerSession";
import { schema } from "./vocabulary_POST.schema";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    const input = schema.parse(superjson.parse(await request.text()));
    if (input.action === "bulkAdd") {
      const rows = await db.insertInto("userVocabulary").values(input.words.map(word => ({
        userId: String(user.id),
        spanish: word.spanish,
        persian: word.persian,
        english: word.english || null,
        example: word.example || null,
        tag: word.tag || "PDF · واژه‌های من",
      }))).returning("id").execute();
      return new Response(superjson.stringify({ ok: true, count: rows.length }), { headers: { "Content-Type": "application/json" } });
    }
    if (input.action === "add") {
      const row = await db.insertInto("userVocabulary").values({
        userId: String(user.id),
        spanish: input.spanish,
        persian: input.persian,
        english: input.english || null,
        example: input.example || null,
        tag: input.tag || "واژه‌های من",
      }).returning("id").executeTakeFirstOrThrow();
      return new Response(superjson.stringify({ ok: true, id: String(row.id) }), { headers: { "Content-Type": "application/json" } });
    }
    if (input.action === "review") {
      const word = await db.selectFrom("userVocabulary").select(["id", "intervalDays", "repetitions", "easeFactor"]).where("id", "=", input.id).where("userId", "=", String(user.id)).executeTakeFirst();
      if (!word) return new Response(superjson.stringify({ error: "این واژه پیدا نشد." }), { status: 404 });
      const now = new Date();
      let interval = Number(word.intervalDays);
      let repetitions = word.repetitions;
      let ease = Number(word.easeFactor);
      if (input.rating === "again") { interval = 10 / 1440; repetitions = 0; }
      else if (input.rating === "hard") { interval = repetitions === 0 ? 1 : Math.max(1, interval * 1.2); repetitions += 1; ease = Math.max(1.3, ease - 0.15); }
      else if (input.rating === "good") { interval = repetitions === 0 ? 1 : repetitions === 1 ? 3 : Math.max(1, interval * ease); repetitions += 1; }
      else { interval = repetitions === 0 ? 3 : repetitions === 1 ? 5 : Math.max(2, interval * ease * 1.3); repetitions += 1; ease = Math.min(3.2, ease + 0.15); }
      const nextReviewAt = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);
      await db.updateTable("userVocabulary").set({
        intervalDays: interval,
        repetitions,
        easeFactor: ease,
        lastReviewedAt: now,
        nextReviewAt,
        correctCount: input.rating === "again" ? sql<number>`correct_count` : sql<number>`correct_count + 1`,
        incorrectCount: input.rating === "again" ? sql<number>`incorrect_count + 1` : sql<number>`incorrect_count`,
      }).where("id", "=", input.id).where("userId", "=", String(user.id)).execute();
      return new Response(superjson.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
    }
    const deleted = await db.deleteFrom("userVocabulary").where("id", "=", input.id).where("userId", "=", String(user.id)).returning("id").executeTakeFirst();
    if (!deleted) return new Response(superjson.stringify({ error: "این واژه پیدا نشد." }), { status: 404 });
    return new Response(superjson.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
  } catch (error) {
    const status = error instanceof NotAuthenticatedError ? 401 : 400;
    const message = status === 401 ? "برای ذخیره واژه ابتدا وارد حساب شو." : error instanceof Error ? error.message : "درخواست نامعتبر است.";
    return new Response(superjson.stringify({ error: message }), { status, headers: { "Content-Type": "application/json" } });
  }
}