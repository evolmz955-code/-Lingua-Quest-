# Third-party notices

## PocketTTS Spanish model

- Model bundle: `pocket_tts_es_int8.litertlm`
- Model repository: https://huggingface.co/litert-community/pocket-tts
- Language / bundled voice used by the app: Spanish (Spain), `es-ES` / `lola`
- Approximate download size: 121 MB
- License: Creative Commons Attribution 4.0 International (CC BY 4.0)
- Attribution: PocketTTS by Kyutai. The LiteRT model bundle is distributed through the LiteRT Community model repository.

The app currently uses `lola` as its female Spain-Spanish voice. Male lines in the two-speaker dialogue studio use the device's selected Spain-Spanish voice.

## MediaPipe Tasks Audio

- Package: `@mediapipe/tasks-audio` version `1.3.0`
- Package repository: https://www.npmjs.com/package/@mediapipe/tasks-audio
- License: Apache License 2.0

## Runtime assets

The neural runtime loads MediaPipe WebAssembly files from jsDelivr and the PocketTTS model bundle from Hugging Face. These are downloaded by the browser at first activation. The model is not embedded in the repository or downloaded automatically at app startup.


## Optional Google Cloud Text-to-Speech

- Service: Google Cloud Text-to-Speech, Chirp 3: HD.
- Spanish (Spain) voices: `es-ES-Chirp3-HD-Vindemiatrix` (female) and `es-ES-Chirp3-HD-Charon` (male).
- Enabled only when `GOOGLE_TTS_API_KEY` is configured on the server and the learner explicitly activates online speech.
- Spoken text is sent to Google Cloud for synthesis. The API key must remain server-side.
- Documentation: https://cloud.google.com/text-to-speech/docs/list-voices-and-types
- Pricing: https://cloud.google.com/text-to-speech/pricing
