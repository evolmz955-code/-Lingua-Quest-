# Lingua Quest

A Persian-first, mobile-first fantasy Spanish-learning app focused on Castilian Spanish (es-ES).

## Migration status

- React pages, reusable components, styles, endpoint clients/schemas, and helper modules have been copied from Floot.
- All 34 public static assets discovered in Floot storage have been imported under `public/_cdn/static/`.
- A standalone Vite + React entry point and package manifest have been added.
- GitHub Actions frontend production build: **passing**.
- The original Floot project remains unchanged as the backup.

## Important limitations

This is a successfully building frontend source migration, not yet an independently deployable full-stack app or installable Android APK.

The existing API endpoints still rely on Floot-specific services:
- Authentication/session handling and Floot's PostgreSQL database
- Floot AI for translation and language-generation features
- Floot API routing, storage behavior, and some realtime/agent services

Those integrations must be replaced or reconfigured before the app can work independently. Do not put provider API keys in browser code or commit secrets.

## Local development

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

See [the migration plan](docs/MIGRATION_PLAN.md) for the next steps. Keep the Floot version available until the independent backend and Android build are tested.
