# Third-party notices

## Kokoro-82M Spanish model (experimental option)

- Model bundle: `kokoro_int8_gpu_fp16.litertlm` (GPU/WebGPU) or `kokoro_int8_fp16.litertlm` (CPU fallback)
- Model repository: https://huggingface.co/litert-community/Kokoro-82M
- Upstream model: https://huggingface.co/hexgrad/Kokoro-82M
- Language / bundled voices used by the app: Spanish (`es`) / female `ef_dora`, male `em_alex`
- Approximate download size: 295 MB
- License: Apache License 2.0
- Distribution: LiteRT Community's single-file MediaPipe / LiteRT-LM bundle includes the model, voices, and text front-ends.

The upstream voice catalogue labels this language as `es`; it does not explicitly identify the voices as `es-ES`. The app therefore presents Kokoro as an experimental Spanish option and includes sample playback so learners can assess the accent. The model is downloaded only after the learner activates it and is not stored in this repository.

## PocketTTS Spanish model

- Model bundle: `pocket_tts_es_int8.litertlm`
- Model repository: https://huggingface.co/litert-community/pocket-tts
- Language / bundled voice used by the app: Spanish (Spain), `es-ES` / `lola`
- Approximate download size: 121 MB
- License: Creative Commons Attribution 4.0 International (CC BY 4.0)
- Attribution: PocketTTS by Kyutai. The LiteRT model bundle is distributed through the LiteRT Community model repository.

PocketTTS remains available as the reference `es-ES` female voice. Male lines use the selected device voice when PocketTTS is selected.

## MediaPipe Tasks Audio

- Package: `@mediapipe/tasks-audio` version `1.3.0`
- Package repository: https://www.npmjs.com/package/@mediapipe/tasks-audio
- License: Apache License 2.0

## Runtime assets

The neural runtime loads MediaPipe WebAssembly files from jsDelivr and the selected LiteRT model bundle from Hugging Face. These assets download only after voice activation. Kokoro and PocketTTS are not embedded in this repository or downloaded automatically at app startup.
