export class GeminiServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiServiceError";
  }
}

export type GeminiRole = "user" | "model";
export type GeminiTurn = { role: GeminiRole; text: string };

export type GeminiGenerateOptions = {
  systemInstruction: string;
  contents: GeminiTurn[];
  maxOutputTokens?: number;
  temperature?: number;
  responseMimeType?: "application/json" | "text/plain";
};

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
    safetyRatings?: unknown[];
  }>;
  error?: { message?: string; status?: string };
};

function getModel(): string {
  const model = (process.env.GEMINI_MODEL || "gemini-3.8-flash").trim();
  if (!/^gemini-[a-zA-Z0-9._-]+$/.test(model)) {
    throw new GeminiServiceError("GEMINI_MODEL contains an invalid model identifier.");
  }
  return model;
}

export async function generateGeminiText(
  options: GeminiGenerateOptions,
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      "سرویس هوش مصنوعی هنوز وصل نشده است. مدیر برنامه باید GEMINI_API_KEY را در تنظیمات سرور وارد کند.",
    );
  }
  if (!options.contents.length) {
    throw new GeminiServiceError("Gemini request must contain at least one conversation turn.");
  }

  const model = getModel();
  const generationConfig: Record<string, unknown> = {
    temperature: options.temperature ?? 0.35,
    maxOutputTokens: options.maxOutputTokens ?? 1200,
  };
  if (options.responseMimeType) {
    generationConfig.responseMimeType = options.responseMimeType;
  }

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: options.systemInstruction }],
          },
          contents: options.contents.map(turn => ({
            role: turn.role,
            parts: [{ text: turn.text }],
          })),
          generationConfig,
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new GeminiServiceError("پاسخ هوش مصنوعی بیش از حد طول کشید. دوباره امتحان کن.");
    }
    throw new GeminiServiceError("اتصال به سرویس هوش مصنوعی ناموفق بود. اتصال سرور را بررسی کن.");
  }

  const payload = await response.json().catch(() => ({} as GeminiResponse)) as GeminiResponse;
  if (!response.ok) {
    const message = payload.error?.message || `Gemini API returned HTTP ${response.status}.`;
    console.error("Gemini API request failed:", response.status, message);
    if (response.status === 401 || response.status === 403) {
      throw new GeminiServiceError("کلید Gemini معتبر نیست یا دسترسی این پروژه فعال نشده است.");
    }
    if (response.status === 429) {
      throw new GeminiServiceError("سهمیه یا محدودیت درخواست هوش مصنوعی پر شده است. کمی بعد دوباره امتحان کن.");
    }
    throw new GeminiServiceError("سرویس هوش مصنوعی پاسخ نداد. تنظیمات مدل و API key را بررسی کن.");
  }

  const candidate = payload.candidates?.[0];
  const text = candidate?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  if (!text) {
    console.error("Gemini returned no text. finishReason:", candidate?.finishReason);
    throw new GeminiServiceError("پاسخ هوش مصنوعی خالی بود یا به‌دلیل محدودیت ایمنی متوقف شد.");
  }
  return text;
}
