import { z } from "zod";
import { importPKCS8, SignJWT } from "jose";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { schema } from "./synthesize_POST.schema";

type GoogleServiceAccount = {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
};

let cachedAccessToken = "";
let cachedAccessTokenExpiresAt = 0;

async function getGoogleCloudAccessToken(): Promise<string> {
  const rawCredentials = process.env.GOOGLE_TTS_SERVICE_ACCOUNT_JSON;
  if (!rawCredentials) throw new Error("Google Cloud Text-to-Speech service account is not configured.");

  let credentials: GoogleServiceAccount;
  try {
    credentials = JSON.parse(rawCredentials) as GoogleServiceAccount;
  } catch {
    throw new Error("Google Cloud Text-to-Speech service account JSON is invalid.");
  }

  if (!credentials.client_email || !credentials.private_key) {
    throw new Error("Google Cloud Text-to-Speech service account is missing required fields.");
  }

  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessTokenExpiresAt > now + 60) {
    return cachedAccessToken;
  }

  const tokenUri = credentials.token_uri || "https://oauth2.googleapis.com/token";
  const privateKey = await importPKCS8(credentials.private_key, "RS256");
  let assertion = new SignJWT({
    scope: "https://www.googleapis.com/auth/cloud-platform",
  })
    .setProtectedHeader({
      alg: "RS256",
      typ: "JWT",
      ...(credentials.private_key_id ? { kid: credentials.private_key_id } : {}),
    })
    .setIssuer(credentials.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600);

  const signedAssertion = await assertion.sign(privateKey);
  const tokenResponse = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: signedAssertion,
    }),
  });
  const tokenData = await tokenResponse.json().catch(() => ({})) as {
    access_token?: string;
    expires_in?: number;
  };

  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error("Google Cloud could not issue a service-account access token.");
  }

  cachedAccessToken = tokenData.access_token;
  cachedAccessTokenExpiresAt = now + Math.max(60, tokenData.expires_in || 3600);
  return cachedAccessToken;
}

const voiceByGender = {
  female: "es-ES-Chirp3-HD-Vindemiatrix",
  male: "es-ES-Chirp3-HD-Charon",
} as const;

export async function handle(request: Request): Promise<Response> {
  try {
    await getServerUserSession(request);
    const input = schema.parse(await request.json());
    const serviceAccount = process.env.GOOGLE_TTS_SERVICE_ACCOUNT_JSON;
    if (!serviceAccount) {
      return Response.json({
        error: "صدای آنلاین روی سرور فعال نشده است؛ GOOGLE_TTS_SERVICE_ACCOUNT_JSON را در تنظیمات سرور قرار بده.",
      }, { status: 503 });
    }

    const accessToken = await getGoogleCloudAccessToken();
    const voiceName = voiceByGender[input.gender];
    const upstream = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        input: { text: input.text },
        voice: { languageCode: "es-ES", name: voiceName },
        audioConfig: {
          audioEncoding: "MP3",
          speakingRate: input.rate,
        },
      }),
    });

    const result = await upstream.json().catch(() => ({})) as {
      audioContent?: string;
    };
    if (!upstream.ok || typeof result.audioContent !== "string" || !result.audioContent) {
      return Response.json({
        error: upstream.status === 429
          ? "سهمیه یا محدودیت درخواست صدای آنلاین گوگل پر شده است؛ کمی بعد دوباره تلاش کن."
          : "ساخت صدای طبیعی آنلاین ناموفق بود؛ حساب سرویس و دسترسی Google Cloud Text-to-Speech را بررسی کن.",
      }, { status: upstream.status === 429 ? 429 : 502 });
    }

    return Response.json({
      audioContent: result.audioContent,
      contentType: "audio/mpeg",
      voiceName: `Google Chirp 3 HD · ${voiceName}`,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return Response.json({ error: "برای استفاده از صدای آنلاین ابتدا وارد حساب شو." }, { status: 401 });
    }
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || "متن برای تبدیل به گفتار معتبر نیست." }, { status: 400 });
    }
    console.error("Speech synthesis failed:", error);
    return Response.json({ error: "ساخت صدای طبیعی آنلاین ناموفق بود؛ دوباره تلاش کن." }, { status: 502 });
  }
}
