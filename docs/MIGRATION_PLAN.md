# Standalone migration plan

## Completed in this repository
- Copied the app's React pages, reusable components, styles, endpoint clients/schemas, and helper modules from Floot.
- Preserved the existing Spanish-from-Spain learning content and Persian-first visual direction.
- Added a Vite + React entry point, package manifest, TypeScript configuration, and GitHub Actions frontend build workflow.
- Kept the original Floot project unchanged as the rollback/backup copy.

## Not yet complete
1. **Static asset verification:** 34 image, audio, and legacy speech assets have been copied to `public/_cdn/static/`, preserving the existing URL paths. Verify all app-used references and remove obsolete model scripts only after confirming they are unused.
2. **Authentication and database:** the current server code expects Floot's PostgreSQL database, environment variables, cookie/session behavior, and server runtime. It is not safe to deploy those endpoints as-is.
3. **AI features:** translation and grammar/chat endpoints call Floot AI. Replace these with a server-side provider adapter; never put API keys in browser code or commit secrets.
4. **API runtime:** the client calls `/_api/*`. A standalone backend and routing layer must be selected and implemented before login, persistence, translation, and chat can work independently.
5. **Realtime/agent endpoints:** retain only if the product still needs them; otherwise remove them after confirming no live feature depends on them.
6. **Native Android:** the source was previously wrapped by Floot/Capacitor. A separate Capacitor configuration and Android build pipeline must be added and tested. No APK has been produced by this repository yet.

## Safe next sequence
- Move and verify the image/audio assets.
- Get the frontend build green in GitHub Actions.
- Replace Floot-specific auth/database/AI integrations with provider-neutral server modules.
- Test vocabulary, stories, grammar, dialogue, login, and audio on mobile.
- Only then generate an Android APK. Keep Floot available until the independent app passes those checks.

## Important
This repository is a source migration and build scaffold, not yet an independently deployable replacement. The Floot version remains the working backup.
