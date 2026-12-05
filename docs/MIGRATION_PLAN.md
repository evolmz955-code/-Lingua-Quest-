# Standalone migration plan

## Completed in this repository

- Migrated the React pages, reusable components, styles, endpoint clients/schemas, and helper modules from Floot.
- Preserved the Persian-first visual direction and the Spain-Spanish (es-ES) learning content.
- Imported all **34 original static assets** (images, audio, legacy TTS files) into `public/_cdn/static/`. Their combined size is 45,232,709 bytes, matching the original Floot inventory; see `migration/assets-manifest.json`.
- Added a standalone Vite + React frontend, Express API runtime, Dockerfile, and GitHub Actions build checks.
- Added PostgreSQL migrations for accounts, sessions, password reset, vocabulary, and private AI conversation history.
- Replaced Floot-dependent auth, vocabulary, password-reset email, chat, conversation review, translation, grammar generation, and PDF learning-content extraction endpoints with standalone modules.
- Added a server-side Gemini adapter. The API key remains in server environment variables, never in the browser or repository.
- Added optional on-device PocketTTS Spanish (Spain) voice Lola, with a sample-preview control and system speech fallback.
- Kept the original Floot project unchanged as the rollback/backup copy.

## Still to complete

1. **Production configuration:** provision a PostgreSQL database, set `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, and SMTP settings (if password reset emails are needed) on a hosting provider. Apply migrations in order.
2. **End-to-end tests:** exercise registration, login, logout, reset password, saved vocabulary, review scheduling, conversation history, Gemini chat/review, translation, grammar generation, and all three PDF import modes against the deployed database.
3. **Realtime and uploads:** the AI chat currently works as a request/response flow. Realtime updates and chat file/image uploads still need a separate object-storage and transport migration.
4. **Other Floot endpoints:** review the retained agent, supervisor, widget, message, library-import, and realtime endpoints. Keep only features the product actually uses; do not expose endpoints that still depend on Floot.
5. **Media QA:** verify the 34 preserved files load in the deployed app, and listen to each bundled narration asset on iPad/iPhone. The file inventory and sizes are verified, but audio quality has not yet been assessed on the target device.
6. **Neural voice QA:** test the PocketTTS Spanish Lola voice on the target iPad and compare it with the current device voice. Confirm load time, first-play delay, pause/resume, and memory use.
7. **Android:** configure Capacitor/Android separately, build a debug APK, and test the same auth, database, audio and offline behaviors. No independent APK has been produced yet.

## Deployment sequence

1. Create a fresh PostgreSQL database and apply `migrations/001_core_schema.sql`, then `migrations/002_chat_tables.sql`.
2. Configure secrets on the hosting provider (never commit `.env`).
3. Deploy the Docker image or run `npm install`, `npm run build`, and `npm start`.
4. Confirm `/healthz` reports a reachable database.
5. Complete end-to-end tests on desktop and iPad before using this as the primary version.

## Important

This is a substantially migrated source tree and a buildable deployment scaffold, not yet a fully tested replacement. Keep Floot available until the independent version passes the end-to-end and mobile checks.
