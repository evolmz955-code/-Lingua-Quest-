# Android implementation plan

## Scope

Build a real Android APK from the existing React/Vite application. Keep the existing web app and its learning features intact. Android packaging must not replace the current app with a reduced demo screen.

This work is isolated on `feature/android-kokoro-litert-tts`. Do not merge it into `main` or change the existing experimental PR without explicit approval.

## Speech engine decision

Use the existing Spanish-only PocketTTS bundle first:

- Model: `pocket_tts_es_int8.litertlm`
- Model source: `litert-community/pocket-tts`
- Locale: `es-ES`
- Default voice: `lola`
- Approximate model download: 121 MB
- Runtime: Android MediaPipe Tasks Audio Text-to-Speech (`com.google.mediapipe:tasks-audio:1.3.0`)
- The model bundle is published under CC-BY-4.0; include the required Kyutai / LiteRT Community attribution in app credits and distribution notes.
- Model is downloaded after the user opts in; do not bundle the model in the APK.
- Speech synthesis must run on-device after download. No per-play TTS service is required.

The existing web implementation already uses this model. Native Android should call the Android MediaPipe API and use the same model/voice so web and Android behavior remain aligned.

The Spanish bundle currently documents Lola as its Spanish voice. Do not promise a second native male neural voice until a compatible Spanish male voice is verified. Keep the existing device-voice fallback for male dialogue lines and label it honestly in the UI.

## Android packaging

- Minimum Android version for the MediaPipe Tasks Audio 1.3.0 runtime is Android 9 (API 28); do not lower this without replacing the runtime.

- Wrap the existing Vite app using Capacitor rather than rebuilding the app as a separate, reduced interface.
- Keep the existing frontend routes, authentication screens, learning sections, settings, and chat UI.
- Add a native Capacitor bridge for PocketTTS model download, status, initialization, speech, pause/resume, cancellation, and cleanup. The bridge uses the CPU delegate for PocketTTS and runs inference on a background executor.
- Store the downloaded model in app-private storage. Show download progress, allow retry/cancel, and check available storage before download.
- Synthesize and play audio away from the UI thread; stop audio cleanly when another utterance starts or the user navigates away.
- Do not silently fall back after a neural-voice failure. Explain the failure and let the learner explicitly switch to the device voice.

## AI chat must remain a first-class feature

The existing chat is implemented in the frontend and backend:

- `endpoints/chat/send_POST.ts`
- `endpoints/chat/conversations_GET.ts`
- `endpoints/chat/history_GET.ts`
- `endpoints/chat/review_POST.ts`
- `helpers/gemini.ts`
- `migrations/002_chat_tables.sql`

The chat prompt is designed for natural Castilian Spanish (Spain), with A2–B2 adaptation, gentle corrections, and Persian clarification only when useful. Preserve that behavior.

Important deployment constraint: AI chat is not offline. It needs an internet connection and a hosted backend configured with `GEMINI_API_KEY`, `DATABASE_URL`, and `JWT_SECRET`. Authentication and conversation history also depend on the PostgreSQL backend. Do not put Gemini API keys in the APK.

Current known limitation: `endpoints/chat/send_POST.ts` rejects chat attachments with HTTP 501. Text chat and conversation review are implemented; attachment support must not be presented as working until its storage flow is tested end-to-end.

## Acceptance checks

1. Vite production build and TypeScript checks pass.
2. Android debug APK builds in GitHub Actions and is attached as an artifact.
3. APK installs and launches on a real Android device.
4. Existing screens and navigation remain available.
5. Sign-in/session persistence and vocabulary APIs work against the configured backend.
6. Chat can create a conversation, send a message, reload history, and request a review.
7. PocketTTS model downloads with progress, survives app restart, initializes, speaks Spanish offline, and can be stopped.
8. The app reports unsupported devices or model/runtime failures clearly.
9. No secrets are committed; no production API key is embedded in the APK.

A successful CI build is not proof of device-level audio compatibility. Real-device testing is still required before calling the Android release verified.
