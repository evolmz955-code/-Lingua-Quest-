# Lingua Quest

A Persian-first, mobile-first fantasy Spanish-learning app focused on Castilian Spanish (es-ES).

## Run the frontend

Requires Node.js 20.19+.

```bash
npm install
npm run dev
```

Create a production frontend bundle with:

```bash
npm run build
npm run preview
```

## Natural Spanish voice

The app includes an **optional on-device neural voice** for Spain Spanish:

- Engine: MediaPipe Tasks Audio 1.3.0.
- Model: PocketTTS Spanish bundle, Spanish bundle (`es-ES`) with the `lola` and `alba` voice IDs, approximately 121 MB.
- The model is downloaded only after the learner activates it from Settings.
- Once available, spoken text is synthesized locally; no per-play TTS API charge is used.
- The app lets learners choose between the bundled `lola` and `alba` Spanish voice IDs and play a sample before practising. Male lines in the two-speaker dialogue studio continue using a selected device voice for now.
- The browser still has the device's Speech Synthesis voice as a fallback if neural TTS is unavailable.
- Speech text is processed on-device. MediaPipe's SDK may send performance and usage metrics; see the linked privacy notice in the source documentation.

The model is licensed CC BY 4.0 and requires attribution to Kyutai. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Migration status

The React application source, page components, styles, endpoint schemas, and dependency inventory have been transferred from Floot. A standalone Vite entry point and build configuration are now present.

**This is not yet a complete independent deployment.** The current screens still call Floot-style `/_api/*` endpoints. Authentication, account creation, session management, vocabulary storage, and password reset now have a standalone Express/PostgreSQL implementation. Password reset email requires SMTP settings in the server environment. AI chat, batch translation and AI grammar generation now use the standalone Gemini adapter and require GEMINI_API_KEY on the server. Realtime message streaming, user file uploads and scheduled/background jobs still need separate migration.

The original image/audio files are still in Floot storage. Their names, current paths, and sizes are tracked in `migration/assets-manifest.json`; references use `/_cdn/static/*`, so the files must be copied into `public/_cdn/static/` before a standalone deployment can reproduce all media.

### Standalone backend configuration

Copy `.env.example` to `.env` on the server and set `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, and GEMINI_API_KEY. Set GEMINI_MODEL if you want to use a different supported model. Add the SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`) if password reset by email is required. Never commit `.env` or its secrets. Create a fresh database and apply both migrations in order: `migrations/001_core_schema.sql` followed by `migrations/002_chat_tables.sql`. They create empty tables and do not copy any Floot user records or conversations.

Run the app with `npm install`, `npm run build`, then `npm start`. For local development, `npm run dev` starts the API and Vite frontend together.

### Docker deployment

Build with `docker build -t lingua-quest .` and run with the environment variables configured in your hosting provider. The container listens on port `3001`; use `/healthz` as the health-check path. Database migrations must be applied once to the target PostgreSQL database before the first account or chat request.

The Floot project remains the backup. Do not remove it until the independent version has been migrated, built, and tested.

## Android

No standalone APK has been built from this repository. Android packaging and native plugin integration remain a later step after the web app and backend migration are verified.
