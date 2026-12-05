import nodemailer, { type Transporter } from "nodemailer";

type ResetEmailArgs = {
  to: string;
  displayName: string;
  code: string;
  expiresInMinutes: number;
};

let cachedTransporter: Transporter | null = null;

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST
    && process.env.SMTP_USER
    && process.env.SMTP_PASSWORDWORD
    && process.env.MAIL_FROM
  );
}

function getTransporter(): Transporter {
  if (!isEmailConfigured()) {
    throw new Error("SMTP_HOST, SMTP_USER, SMTP_PASSWORD and MAIL_FROM must be configured.");
  }

  if (!cachedTransporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      },
    });
  }

  return cachedTransporter;
}

export async function sendResetEmail(args: ResetEmailArgs): Promise<void> {
  const appName = "Lingua Quest";
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM,
    to: args.to,
    subject: "Your Lingua Quest password reset code",
    text: `Hello ${args.displayName},\n\nYour Lingua Quest password reset code is: ${args.code}\n\nIt expires in ${args.expiresInMinutes} minutes. If you did not request this, you can ignore this email.\n\nLingua Quest`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#302044;line-height:1.7"><div style="max-width:480px;margin:32px auto;padding:28px;border:1px solid #e8dfef;border-radius:18px"><h2>${appName}</h2><p>Hello ${escapeHtml(args.displayName)},</p><p>Your password reset code is:</p><p style="font-size:30px;font-weight:700;letter-spacing:7px;background:#f6f1fa;padding:18px;text-align:center;border-radius:12px">${args.code}</p><p>This code expires in ${args.expiresInMinutes} minutes.</p><p>If you did not request this, you can ignore this email.</p></div></body></html>`,
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char] || char);
}
