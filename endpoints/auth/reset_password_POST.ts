import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "../../helpers/db";
import { generatePasswordHash } from "../../helpers/generatePasswordHash";
import { schema } from "./reset_password_POST.schema";
import superjson from "superjson";

function makeCodeHash(userId: number, code: string): string {
  const secret = process.env.JWT_SECRET || "";
  return createHmac("sha256", secret).update(`${userId}:${code}`).digest("hex");
}

function safeEqualHex(left: string, right: string): boolean {
  const expected = Buffer.from(left, "hex");
  const actual = Buffer.from(right, "hex");
  return expected.length === actual.length
    && expected.length > 0
    && timingSafeEqual(expected, actual);
}

function response(body: unknown, status = 200): Response {
  return new Response(superjson.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function handle(request: Request): Promise<Response> {
  try {
    const input = schema.parse(superjson.parse(await request.text()));
    const email = input.email.trim().toLowerCase();
    const user = await db.selectFrom("users")
      .select(["id"])
      .where("email", "=", email)
      .limit(1)
      .executeTakeFirst();

    if (!user) {
      return response({ message: "The code is invalid or has expired." }, 400);
    }

    const passwordHash = await generatePasswordHash(input.newPassword);
    const outcome = await db.transaction().execute(async trx => {
      const reset = await trx.selectFrom("passwordResetCodes")
        .select(["id", "codeHash", "attempts", "expiresAt"])
        .where("userId", "=", user.id)
        .where("usedAt", "is", null)
        .orderBy("createdAt", "desc")
        .limit(1)
        .forUpdate()
        .executeTakeFirst();

      if (!reset || new Date(reset.expiresAt) <= new Date() || reset.attempts >= 5) {
        return "invalid" as const;
      }

      const actualHash = makeCodeHash(Number(user.id), input.code.replace(/\s/g, ""));
      if (!safeEqualHex(reset.codeHash, actualHash)) {
        await trx.updateTable("passwordResetCodes")
          .set({ attempts: reset.attempts + 1 })
          .where("id", "=", reset.id)
          .execute();
        return "invalid" as const;
      }

      await trx.insertInto("userPasswords")
        .values({ userId: user.id, passwordHash })
        .onConflict(oc => oc.column("userId").doUpdateSet({ passwordHash }))
        .execute();

      await trx.updateTable("passwordResetCodes")
        .set({ usedAt: new Date() })
        .where("id", "=", reset.id)
        .execute();

      // Revoke all active sessions after a password change.
      await trx.deleteFrom("sessions").where("userId", "=", user.id).execute();
      await trx.deleteFrom("loginAttempts")
        .where("email", "=", email)
        .where("success", "=", false)
        .execute();

      return "ok" as const;
    });

    if (outcome !== "ok") {
      return response({ message: "The code is invalid or has expired." }, 400);
    }
    return response({ ok: true });
  } catch (error) {
    console.error("Password reset failed:", error);
    return response({
      message: error instanceof Error ? error.message : "Could not reset the password.",
    }, 400);
  }
}
