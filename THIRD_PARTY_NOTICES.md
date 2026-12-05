# Third-party notices

## PocketTTS Spanish model

- Model bundle: `pocket_tts_es_int8.litertlm`
- Model repository: https://huggingface.co/litert-community/pocket-tts
- Language / bundled voice: Spanish (Spain), `es-ES` / `lola`
- Approximate download size: 121 MB
- License: Creative Commons Attribution 4.0 International (CC BY 4.0)
- Attribution: PocketTTS by Kyutai. The LiteRT model bundle is distributed through the LiteRT Community model repository.

The bundled Spanish voice is female. The app uses the device's selected speech voice for male dialogue lines until a suitable male neural Spanish voice is separately evaluated and added.

## MediaPipe Tasks Audio

- Package: `@mediapipe/tasks-audio` version `1.3.0`
- Package repository: https://www.npmjs.com/package/@mediapipe/tasks-audio
- License: Apache License 2.0

## Runtime assets

The neural runtime loads MediaPipe WebAssembly files from jsDelivr and the PocketTTS model bundle from Hugging Face. These are downloaded by the browser at first activation. The model is not embedded in the repository or downloaded automatically at app startup.
