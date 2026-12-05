export type GeminiTurn = {
  role: "user" | "model";
  text: string;
  inlineData?: Array<{ mimeType: string; data: string }>;
};

export class GeminiApiError extends Error {
  constructor(
    message: string,
    readonly status = 503,
  ) {
    super(message);
    this.name = "GeminiApiError";
  }
}

type GenerateOptions = {
  systemInstruction: string;
  turns: GeminiTurn[];
  responseMimeType?: "text/plain" | "application/json";
  maxOutputTokens?: number;
};

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
    finishReason?: string;
  }>;
  modelVersion?: string;
  error?: { message?: string; status?: string };
};

export async function generateGeminiText(options: GenerateOptions): Promise<{
  text: string;
  model: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = (process.env.GEMINI_MODEL || "gemini-3.8-flash").trim();

  if (!apiKey) {
    throw new GeminiApiError(
      "کلید Gemini روی سرور تنظیم نشده است. مدیر برنامه باید GEMINI_API_KEY را در محیط سرور وارد کند.",
      503,
    );
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) {
    throw new GeminiApiError("نام مدل Gemini در تنظیمات سرور معتبر نیست.", 500);
  }
  if (!options.turns.length) {
    throw new GeminiApiError("پیام ورودی خالی است.", 400);
  }

  const responseMimeType = options.responseMimeType ?? "text/plain";
  const maxOutputTokens = Math.max(
    64,
    Math.min(8192, Math.floor(options.maxOutputTokens ?? 1200)),
  );

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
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
            parts: [
              ...(turn.text ? [{ text: turn.text }] : []),
              ...(turn.inlineData || []).map(file => ({
                inlineData: { mimeType: file.mimeType, data: file.data },
              })),
            ],
          })),
          generationConfig: {
            responseMimeType,
            maxOutputTokens,
          },
        }),
        signal: AbortSignal.timeout(45_000),
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new GeminiApiError("پاسخ هوش مصنوعی بیش از حد طول کشید. دوباره امتحان کن.", 504);
    }
    throw new GeminiApiError("اتصال به سرویس هوش مصنوعی برقرار نشد. اتصال سرور را بررسی کن.", 502);
  }

  let payload: GeminiResponse;
  try {
    payload = await response.json() as GeminiResponse;
  } catch {
    throw new GeminiApiError("پاسخ سرویس هوش مصنوعی قابل خواندن نبود.", 502);
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new GeminiApiError("کلید Gemini معتبر نیست یا دسترسی این پروژه به مدل فعال نشده است.", 503);
    }
    if (response.status === 429) {
      throw new GeminiApiError("سهمیه یا محدودیت درخواست Gemini پر شده است. کمی بعد دوباره امتحان کن.", 429);
    }
    if (response.status === 400 || response.status === 404) {
      throw new GeminiApiError(
        "درخواست Gemini یا نام مدل رد شد. مقدار GEMINI_MODEL را در تنظیمات سرور بررسی کن.",
        502,
      );
    }
    throw new GeminiApiError("سرویس هوش مصنوعی موقتاً در دسترس نیست.", 503);
  }

  const candidate = payload.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .filter(part => typeof part.text === "string" && !part.thought)
    .map(part => part.text)
    .join("")
    .trim();

  if (!text) {
    if (candidate?.finishReason === "SAFETY") {
      throw new GeminiApiError("این درخواست به‌دلیل محدودیت‌های ایمنی قابل پاسخ‌گویی نبود.", 422);
    }
    throw new GeminiApiError("مدل پاسخ متنی معتبری برنگرداند. دوباره امتحان کن.", 502);
  }

  return { text, model: payload.modelVersion || model };
}
