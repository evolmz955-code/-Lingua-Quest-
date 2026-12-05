import { createHmac, randomInt } from "node:crypto";
import { sql } from "kysely";
import { db } from "../../helpers/db";
import { sendResetEmail, isEmailConfigured } from "../../helpers/email";
import { schema } from "./request_password_reset_POST.schema";
import superjson from "superjson";

const MAX_CODES_PER_HOUR = 5;
const CODE_TTL_MINUTES = 15;

function makeCodeHash(userId: number, code: string): string {
  const secret = process.env.JWT_SECRET || "";
  return createHmac("sha256", secret).update(`${userId}:${code}`).digest("hex");
}

function response(body: unknown, status = 200): Response {
  return new Response(superjson.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function handle(request: Request): Promise<Response> {
  try {
    if (!isEmailConfigured()) {
      return response({
        message: "Password reset email is not configured on this server yet.",
      }, 503);
    }

    const input = schema.parse(superjson.parse(await request.text()));
    const email = input.email.trim().toLowerCase();
    const user = await db.selectFrom("users")
      .select(["id", "email", "displayName"])
      .where(sql`LOWER(email)`, "=", email)
      .limit(1)
      .executeTakeFirst();

    // Do not reveal whether an email address has an account.
    if (!user) return response({ ok: true });

    const recent = await db.selectFrom("passwordResetCodes")
      .select(eb => eb.fn.countAll<number>().as("count"))
      .where("userId", "=", user.id)
      .where("createdAt", ">=", new Date(Date.now() - 60 * 60 * 1000))
      .executeTakeFirst();

    if (Number(recent?.count || 0) >= MAX_CODES_PER_HOUR) {
      // Return the same result as an unknown email to avoid account enumeration.
      return response({ ok: true });
    }

    const code = randomInt(0, 100_000_000).toString().padStart(8, "0");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CODE_TTL_MINUTES * 60 * 1000);
    const codeHash = makeCodeHash(Number(user.id), code);

    const resetRow = await db.transaction().execute(async trx => {
      // Only the most recently issued, unused code can be redeemed.
      await trx.updateTable("passwordResetCodes")
        .set({ usedAt: now })
        .where("userId", "=", user.id)
        .where("usedAt", "is", null)
        .execute();

      return await trx.insertInto("passwordResetCodes")
        .values({
          userId: user.id,
          codeHash,
          expiresAt,
          attempts: 0,
          createdAt: now,
          usedAt: null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
    });

    try {
      await sendResetEmail({
        to: user.email,
        displayName: user.displayName,
        code,
        expiresInMinutes: CODE_TTL_MINUTES,
      });
    } catch (error) {
      await db.deleteFrom("passwordResetCodes")
        .where("id", "=", resetRow.id)
        .execute();
      console.error("Password reset email delivery failed:", error);
      // Keep the response identical for known and unknown email addresses.
      // Delivery failures are logged on the server without revealing account existence.
      return response({ ok: true });
    }

    return response({ ok: true });
  } catch (error) {
    console.error("Password reset request failed:", error);
    return response({
      message: error instanceof Error ? error.message : "Could not request a password reset.",
    }, 400);
  }
}
