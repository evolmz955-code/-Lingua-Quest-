import { z } from "zod";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { schema } from "./synthesize_POST.schema";

const voiceByGender = {
  female: "es-ES-Chirp3-HD-Vindemiatrix",
  male: "es-ES-Chirp3-HD-Charon",
} as const;

export async function handle(request: Request): Promise<Response> {
  try {
    await getServerUserSession(request);
    const input = schema.parse(await request.json());
    const apiKey = process.env.GOOGLE_TTS_API_KEY;
    if (!apiKey) {
      return Response.json({
        error: "صدای آنلاین روی سرور فعال نشده است؛ GOOGLE_TTS_API_KEY را در تنظیمات سرور قرار بده.",
      }, { status: 503 });
    }

    const voiceName = voiceByGender[input.gender];
    const upstream = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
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
          : "ساخت صدای طبیعی آنلاین ناموفق بود؛ کلید و دسترسی Google Cloud Text-to-Speech را بررسی کن.",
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
