import nodemailer from "nodemailer";
import { db } from "../../helpers/db";
import { sql } from "kysely";
import { createHash, randomInt } from "node:crypto";
import superjson from "superjson";
import { schema } from "./request_password_reset_POST.schema";

const CODE_TTL_MINUTES = 15;
const MAX_CODES_PER_HOUR = 3;

class SmtpNotConfiguredError extends Error {
  constructor() {
    super("ارسال ایمیل بازیابی هنوز روی سرور تنظیم نشده است. لطفاً با پشتیبانی تماس بگیر.");
    this.name = "SmtpNotConfiguredError";
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hashResetCode(userId: number, code: string): string {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

function createMailTransport() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD;
  const from = process.env.MAIL_FROM?.trim();

  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new SmtpNotConfiguredError();
  }
  if ((user && !pass) || (!user && pass)) {
    throw new SmtpNotConfiguredError();
  }

  return {
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      ...(user && pass ? { auth: { user, pass } } : {}),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    }),
    from,
  };
}

export async function handle(request: Request) {
  try {
    const input = schema.parse(superjson.parse(await request.text()));
    const normalizedEmail = input.email.trim().toLowerCase();

    // Check SMTP configuration before looking up an account, so this endpoint
    // does not reveal whether a particular email address is registered.
    const { transporter, from } = createMailTransport();

    const user = await db
      .selectFrom("users")
      .select(["id", "email"])
      .where(sql`LOWER(users.email)`, "=", normalizedEmail)
      .orderBy("id")
      .executeTakeFirst();

    if (user) {
      const now = new Date();
      const recent = await db
        .selectFrom("passwordResetCodes")
        .select(db.fn.countAll<number>().as("count"))
        .where("userId", "=", user.id)
        .where("createdAt", ">=", new Date(now.getTime() - 60 * 60 * 1000))
        .executeTakeFirst();

      if (Number(recent?.count ?? 0) < MAX_CODES_PER_HOUR) {
        const code = randomInt(0, 100_000_000).toString().padStart(8, "0");

        const resetRow = await db.transaction().execute(async (trx) => {
          await trx
            .updateTable("passwordResetCodes")
            .set({ usedAt: now })
            .where("userId", "=", user.id)
            .where("usedAt", "is", null)
            .execute();

          return trx
            .insertInto("passwordResetCodes")
            .values({
              userId: user.id,
              codeHash: hashResetCode(user.id, code),
              expiresAt: new Date(now.getTime() + CODE_TTL_MINUTES * 60 * 1000),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
        });

        try {
          await transporter.sendMail({
            from,
            to: user.email,
            subject: "Your Lingua Quest password reset code",
            text: `Your Lingua Quest password reset code is ${code}. It expires in ${CODE_TTL_MINUTES} minutes. If you did not ask to reset your password, ignore this email.`,
            html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><p>Your Lingua Quest password reset code is:</p><p style="font-size:30px;font-weight:700;letter-spacing:5px;font-family:monospace">${code}</p><p>This code expires in ${CODE_TTL_MINUTES} minutes. If you did not request a reset, ignore this email.</p></div>`,
          });
        } catch (mailError) {
          await db
            .updateTable("passwordResetCodes")
            .set({ usedAt: new Date() })
            .where("id", "=", resetRow.id)
            .execute();
          console.error("Password reset email delivery failed:", mailError);
          return new Response(superjson.stringify({
            message: "ایمیل بازیابی ارسال نشد. تنظیمات ایمیل سرور را بررسی کن یا با پشتیبانی تماس بگیر.",
          }), {
            status: 502,
            headers: { "Content-Type": "application/json" },
          });
        }
      }
    }

    // Same response whether or not an account exists.
    return new Response(superjson.stringify({ ok: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    if (error instanceof SmtpNotConfiguredError) {
      return new Response(superjson.stringify({ message: error.message }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }
    console.error("Password reset request failed:", error);
    return new Response(
      superjson.stringify({ message: "Could not send a reset code" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }
}
