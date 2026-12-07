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

The app offers two optional on-device Spanish TTS engines through MediaPipe Tasks Audio 1.3.0:

- **Kokoro-82M (experimental):** approximately 295 MB. Female voice `ef_dora` and male voice `em_alex`; both are synthesized locally. The model labels Spanish as `es`, not explicitly `es-ES`, so learners should audition the voices before treating the accent as Castilian Spanish. The app uses the GPU bundle when WebGPU is available and the CPU bundle otherwise.
- **PocketTTS (reference alternative):** approximately 121 MB. Its bundled `lola` voice is labeled Spanish (Spain), `es-ES`; it is used for female speech. Male dialogue lines use the selected Spanish device voice.

The learner chooses the engine in Settings. Models download only after activation, are not bundled in the repository, and do not incur a per-play TTS API charge. If neural TTS fails, the app reports the error instead of silently switching voices; the learner can explicitly disable it to use the browser's Speech Synthesis voice.

Speech is synthesized on-device. MediaPipe's SDK may send performance and usage metrics; see the linked privacy notice in the source documentation.

Kokoro's LiteRT model bundle is Apache 2.0. PocketTTS is CC BY 4.0 and requires attribution to Kyutai. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Migration status

The React application source, page components, styles, endpoint schemas, and dependency inventory have been transferred from Floot. A standalone Vite entry point and build configuration are now present.

**The web app is not yet a fully verified independent deployment.** Authentication, registration, sessions, vocabulary storage, password reset, chat history, AI chat, conversation review, batch translation, AI grammar generation, and PDF learning-content extraction have standalone Express/PostgreSQL/Gemini implementations. Gemini requires `GEMINI_API_KEY` on the server; password reset email requires SMTP settings. Realtime streaming, chat attachment uploads, scheduled/background jobs, and a production-hosted database/API still need end-to-end testing or migration. PDF import now supports locally extracted text and small scanned PDFs through Gemini; this endpoint still needs a real-device end-to-end test.

All 34 original static image, audio and legacy speech assets have been copied to `public/_cdn/static/`, preserving their `/_cdn/static/*` URLs. The GitHub tree reports the same 45,232,709 total bytes as the Floot inventory; each file is marked size-verified in `migration/assets-manifest.json`.

### Standalone backend configuration

Copy `.env.example` to `.env` on the server and set `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, and GEMINI_API_KEY. Set GEMINI_MODEL if you want to use a different supported model. Add the SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`) if password reset by email is required. Set `TRUST_PROXY=1` only when your host places exactly one trusted reverse proxy in front of the app; otherwise leave it at `0`. Never commit `.env` or its secrets. Create a fresh, empty PostgreSQL database and run `npm run db:migrate`. This applies `migrations/001_core_schema.sql` and `migrations/002_chat_tables.sql` in order. These migrations create the schema only; they do not copy Floot user records or conversations.

Run the app with `npm install`, `npm run build`, then `npm start`. For local development, `npm run dev` starts the API and Vite frontend together.

### Server-side safety defaults

The server disables Express identification, adds basic browser security headers, and rate-limits API traffic, sign-in, account creation, password-reset actions, and AI requests. API and health responses use `Cache-Control: no-store`.

The rate limiter is held in server memory and protects a single API instance. Before running multiple instances, configure a shared rate-limit store such as Redis. The server does not trust forwarded client IP headers by default; set `TRUST_PROXY=1` only behind one trusted reverse proxy that overwrites those headers.

### Docker deployment

Build with `docker build -t lingua-quest .` and run with the environment variables configured in your hosting provider. The container listens on port `3001`; use `/healthz` as the health-check path. Run `npm run db:migrate` once against the target PostgreSQL database before the first account or chat request.

The Floot project remains the backup. Do not remove it until the independent version has been migrated, built, and tested.

## Android

No standalone APK has been built from this repository. Android packaging and native plugin integration remain a later step after the web app and backend migration are verified.


## Live preview in GitHub Codespaces

This repository includes a ready-to-use Codespaces development environment.

1. Open the repository on GitHub, select **Code → Codespaces → Create codespace on main**.
2. Wait for the first setup to finish. Codespaces installs Node dependencies and starts a private PostgreSQL database, then applies the database migrations.
3. In the Codespaces terminal, run:

   ```bash
   npm run dev
   ```

4. Open the forwarded **5173 · Lingua Quest · Live preview** port. The preview opens in the Codespaces browser; frontend requests to `/_api` are proxied to the Express API on port 3001.

The local Codespaces database and JWT secret are for development only. AI translation and chat need a valid `GEMINI_API_KEY`; add it as a Codespaces secret or to an ignored local `.env` file. Never commit API keys or production credentials. The preview port is private by default and is accessible only to the Codespace owner.

A Codespace is an interactive development preview, not a permanent public deployment. For a public, always-on app URL, deploy the frontend and backend with a production PostgreSQL database and server-side secrets as described above.
