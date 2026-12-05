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

## Migration status

The React application source, page components, styles, endpoint schemas, and dependency inventory have been transferred from Floot. A standalone Vite entry point and build configuration are now present.

**This is not yet a complete independent deployment.** The current screens still call Floot-style `/_api/*` endpoints. Authentication, PostgreSQL access, AI translation/chat, realtime messaging, file uploads, and scheduled/background jobs still depend on Floot services and must be replaced or reconfigured before those features will work outside Floot.

The original image/audio files are still in Floot storage. Their names, current paths, and sizes are tracked in `migration/assets-manifest.json`; references use `/_cdn/static/*`, so the files must be copied into `public/_cdn/static/` before a standalone deployment can reproduce all media.

The Floot project remains the backup. Do not remove it until the independent version has been migrated, built, and tested.

## Android

No standalone APK has been built from this repository. Android packaging and native plugin integration remain a later step after the web app and backend migration are verified.
