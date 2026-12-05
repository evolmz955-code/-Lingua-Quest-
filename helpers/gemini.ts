export class GeminiApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = "GeminiApiError";
    this.status = status;
  }
}

// Backward-compatible name for any endpoint using the earlier error export.
export class GeminiServiceError extends GeminiApiError {
  constructor(message: string, status = 503) {
    super(message, status);
    this.name = "GeminiServiceError";
  }
}

export type GeminiRole = "user" | "model";
export type GeminiTurn = { role: GeminiRole; text: string };

export type GeminiGenerateOptions = {
  systemInstruction: string;
  turns: GeminiTurn[];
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
    throw new GeminiApiError("GEMINI_MODEL contains an invalid model identifier.", 500);
  }
  return model;
}

export async function generateGeminiText(
  options: GeminiGenerateOptions,
): Promise<{ text: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiApiError(
      "سرویس هوش مصنوعی هنوز وصل نشده است. مدیر برنامه باید GEMINI_API_KEY را در تنظیمات سرور وارد کند.",
      503,
    );
  }
  if (!options.turns.length) {
    throw new GeminiApiError("Gemini request must contain at least one conversation turn.", 400);
  }

  const model = getModel();
  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: options.maxOutputTokens ?? 1200,
  };
  if (typeof options.temperature === "number") {
    generationConfig.temperature = options.temperature;
  }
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
          contents: options.turns.map(turn => ({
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
      throw new GeminiApiError("پاسخ هوش مصنوعی بیش از حد طول کشید. دوباره امتحان کن.", 504);
    }
    throw new GeminiApiError("اتصال به سرویس هوش مصنوعی ناموفق بود. اتصال سرور را بررسی کن.", 502);
  }

  const payload = await response.json().catch(() => ({} as GeminiResponse)) as GeminiResponse;
  if (!response.ok) {
    // Do not return Google's raw error message: it may disclose project or key metadata.
    console.error("Gemini API request failed:", response.status, payload.error?.status || "unknown");
    if (response.status === 401 || response.status === 403) {
      throw new GeminiApiError("کلید Gemini معتبر نیست یا دسترسی این پروژه فعال نشده است.", 503);
    }
    if (response.status === 429) {
      throw new GeminiApiError("سهمیه یا محدودیت درخواست هوش مصنوعی پر شده است. کمی بعد دوباره امتحان کن.", 429);
    }
    throw new GeminiApiError("سرویس هوش مصنوعی پاسخ نداد. تنظیمات مدل و API key را بررسی کن.", 502);
  }

  const candidate = payload.candidates?.[0];
  const text = candidate?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  if (!text) {
    console.error("Gemini returned no text. finishReason:", candidate?.finishReason);
    throw new GeminiApiError("پاسخ هوش مصنوعی خالی بود یا به‌دلیل محدودیت ایمنی متوقف شد.", 502);
  }
  return { text };
}
