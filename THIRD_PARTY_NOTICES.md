# Third-party notices

## PocketTTS Spanish model

- Model bundle: `pocket_tts_es_int8.litertlm`
- Model repository: https://huggingface.co/litert-community/pocket-tts
- Language / bundled voice used by the app: Spanish (Spain), `es-ES` / `lola`
- Approximate download size: 121 MB
- License: Creative Commons Attribution 4.0 International (CC BY 4.0)
- Attribution: PocketTTS by Kyutai. The LiteRT model bundle is distributed through the LiteRT Community model repository.

The app keeps PocketTTS `lola` as an es-ES-labelled female option. Kokoro is an optional experimental model with Spanish voice IDs `ef_dora` (female) and `em_alex` / `em_santa` (male). Kokoro exposes Spanish as the generic `es` locale; it is not documented as a Spain-specific accent.

## Kokoro-82M Spanish model

- Model bundles: `kokoro_int8_gpu_fp16.litertlm` (GPU) and `kokoro_int8_fp16.litertlm` (CPU fallback)
- Model repository: https://huggingface.co/litert-community/Kokoro-82M
- Download size: approximately 295 MB
- License: Apache License 2.0
- Runtime: on-device MediaPipe Text-to-Speech; no per-play API charge

## MediaPipe Tasks Audio

- Package: `@mediapipe/tasks-audio` version `1.3.0`
- Package repository: https://www.npmjs.com/package/@mediapipe/tasks-audio
- License: Apache License 2.0

## Runtime assets

The neural runtime loads MediaPipe WebAssembly files from jsDelivr and the selected PocketTTS or Kokoro model bundle from Hugging Face. These are downloaded by the browser at first activation. Model files are not embedded in the repository or downloaded automatically at app startup.
