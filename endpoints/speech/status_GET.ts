export async function handle(_request: Request): Promise<Response> {
  return Response.json({
    configured: Boolean(process.env.GOOGLE_TTS_SERVICE_ACCOUNT_JSON),
    provider: "Google Cloud Text-to-Speech · Chirp 3 HD",
    locale: "es-ES",
  }, {
    headers: { "Cache-Control": "no-store" },
  });
}
