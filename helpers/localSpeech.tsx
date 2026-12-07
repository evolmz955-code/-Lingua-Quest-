type VoiceGender = "female" | "male";
export type NaturalSpanishVoiceEngine = "kokoro" | "pocket";

type NeuralSpeechEngine = import("@mediapipe/tasks-audio").TextToSpeech;

const NATURAL_VOICE_ENABLED_KEY = "lingua-quest-natural-es-es-enabled";
const NATURAL_VOICE_ENGINE_KEY = "lingua-quest-natural-es-es-engine";
const POCKET_TTS_MODEL_URL =
  "https://huggingface.co/litert-community/pocket-tts/resolve/main/pocket_tts_es_int8.litertlm";
const KOKORO_GPU_MODEL_URL =
  "https://huggingface.co/litert-community/Kokoro-82M/resolve/main/kokoro_int8_gpu_fp16.litertlm";
const KOKORO_CPU_MODEL_URL =
  "https://huggingface.co/litert-community/Kokoro-82M/resolve/main/kokoro_int8_fp16.litertlm";
const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@1.3.0/wasm";

// iPadOS Safari/WebKit can pass MediaPipe's basic SIMD probe but still reject
// relaxed-SIMD opcodes in the optimized WASM binary. Use the compatibility
// no-SIMD build on Apple mobile browsers instead.
function needsWasmCompatibilityBuild(): boolean {
  if (typeof navigator === "undefined") return false;
  const userAgent = navigator.userAgent;
  const isIOSDevice = /iPad|iPhone|iPod/i.test(userAgent);
  const isIPadOSDesktopMode =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isIOSDevice || isIPadOSDesktopMode;
}

let selectedEngineInMemory: NaturalSpanishVoiceEngine = "kokoro";
let activeUtterance: SpeechSynthesisUtterance | null = null;
let finishPlayback: (() => void) | null = null;
let neuralEngine: NeuralSpeechEngine | null = null;
let neuralEnginePromise: Promise<NeuralSpeechEngine> | null = null;
let neuralEngineModel: NaturalSpanishVoiceEngine | null = null;
let activeAudioContext: AudioContext | null = null;
let activeAudioSource: AudioBufferSourceNode | null = null;
let playbackGeneration = 0;
let neuralSpeakInProgress = false;
let neuralPauseRequested = false;

function describeVoiceInitializationError(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as Error & { cause?: unknown }).cause;
    return cause === undefined
      ? `${error.name}: ${error.message}`
      : `${error.name}: ${error.message}; علت: ${describeVoiceInitializationError(cause)}`;
  }
  if (typeof error === "string") return error;
  if (typeof Event !== "undefined" && error instanceof Event) {
    const target = error.target as (EventTarget & {
      src?: string;
      currentSrc?: string;
      status?: number;
      statusText?: string;
      error?: unknown;
      message?: string;
    }) | null;
    const details = [
      `event=${error.type || "unknown"}`,
      target?.constructor?.name ? `target=${target.constructor.name}` : "",
      target?.status ? `status=${target.status}` : "",
      target?.statusText || "",
      target?.currentSrc || target?.src || "",
      target?.message || "",
      target?.error ? describeVoiceInitializationError(target.error) : "",
    ].filter(Boolean);
    return details.join("; ") || "مرورگر یک رویداد خطا فرستاد اما جزئیات آن را ارائه نکرد.";
  }
  if (error && typeof error === "object") {
    const value = error as Record<string, unknown>;
    const parts = ["name", "message", "code", "status", "statusText", "url"]
      .filter(key => value[key] !== undefined)
      .map(key => `${key}=${String(value[key])}`);
    if (parts.length) return parts.join("; ");
  }
  try {
    return String(error);
  } catch {
    return "خطای نامشخص";
  }
}

function getAudioContext(): AudioContext {
  if (!activeAudioContext || activeAudioContext.state === "closed") {
    activeAudioContext = new AudioContext();
  }
  return activeAudioContext;
}

function chooseSpanishVoice(
  gender: VoiceGender,
  preferredVoiceURI?: string,
): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !window.speechSynthesis) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (preferredVoiceURI) {
    const preferred = voices.find(voice => voice.voiceURI === preferredVoiceURI);
    if (preferred) return preferred;
  }
  const spanish = voices.filter(voice =>
    voice.lang.toLowerCase().replace(/_/g, "-").startsWith("es"),
  );
  const spain = spanish.filter(
    voice => voice.lang.toLowerCase().replace(/_/g, "-") === "es-es",
  );
  const candidates = spain.length ? spain : spanish;
  const qualityScore = (voice: SpeechSynthesisVoice) =>
    (/(neural|natural|enhanced|premium)/i.test(voice.name) ? 30 : 0)
    + (!voice.localService ? 8 : 0)
    + (/(google|microsoft)/i.test(voice.name) ? 4 : 0);
  const genderPattern =
    gender === "female"
      ? /(female|woman|mujer|monica|helena|laura|lucia|elena)/i
      : /(male|man|hombre|jorge|pablo|diego|alvaro|raul)/i;
  const ranked = [...candidates].sort(
    (a, b) => qualityScore(b) - qualityScore(a),
  );
  return ranked.find(voice => genderPattern.test(voice.name)) ?? ranked[0];
}

/** Kokoro is the recommended experimental engine; PocketTTS remains the es-ES reference voice. */
export function getNaturalSpanishVoiceEngine(): NaturalSpanishVoiceEngine {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(NATURAL_VOICE_ENGINE_KEY);
      if (stored === "kokoro" || stored === "pocket") selectedEngineInMemory = stored;
    } catch {
      // Keep the in-memory preference when storage is unavailable.
    }
  }
  return selectedEngineInMemory;
}

export async function selectNaturalSpanishVoiceEngine(
  engine: NaturalSpanishVoiceEngine,
): Promise<void> {
  if (engine !== "kokoro" && engine !== "pocket") return;
  if (getNaturalSpanishVoiceEngine() === engine) return;

  await stopLocalSpanish();
  let engineToClose = neuralEngine;
  if (!engineToClose && neuralEnginePromise) {
    engineToClose = await neuralEnginePromise.catch(() => null);
  }
  try {
    engineToClose?.cancel();
    engineToClose?.close();
  } catch {
    // The browser may already have released the underlying runtime.
  }
  neuralEngine = null;
  neuralEnginePromise = null;
  neuralEngineModel = null;
  selectedEngineInMemory = engine;
  try {
    window.localStorage.setItem(NATURAL_VOICE_ENGINE_KEY, engine);
  } catch {
    // The engine remains selected for this session.
  }
}

export function isNaturalSpanishVoiceEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(NATURAL_VOICE_ENABLED_KEY) === "true";
  } catch {
    return false;
  }
}

export function isNaturalSpanishVoiceReady(): boolean {
  return neuralEngine !== null;
}

export function disableNaturalSpanishVoice(): void {
  try {
    window.localStorage.setItem(NATURAL_VOICE_ENABLED_KEY, "false");
  } catch {
    // The device may block local storage; the in-memory preference still changes.
  }
}

async function supportsWebGpu(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const browserWithGpu = navigator as Navigator & {
    gpu?: { requestAdapter?: () => Promise<unknown> };
  };
  if (!browserWithGpu.gpu?.requestAdapter) return false;
  try {
    return Boolean(await browserWithGpu.gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function verifyModelAssetAccess(url: string): Promise<void> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      headers: { Range: "bytes=0-0" },
      signal: controller.signal,
    });
    const details = `HTTP ${response.status}; type=${response.type}; finalUrl=${response.url}`;
    if (!response.ok && response.status !== 206) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`سرور فایل مدل را با موفقیت تحویل نداد (${details}).`);
    }
    await response.body?.cancel().catch(() => undefined);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("سرور فایل مدل")) throw error;
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    throw new Error(
      `آزمایش دسترسی مرورگر به فایل مدل شکست خورد: ${reason}. این معمولاً به CORS، تغییرمسیر CDN یا اتصال شبکه مربوط است.`,
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function prepareNaturalSpanishVoice(): Promise<string> {
  if (typeof window === "undefined" || typeof WebAssembly === "undefined") {
    throw new Error("مرورگر این دستگاه از موتور گفتار عصبی پشتیبانی نمی‌کند.");
  }
  if (!( "AudioContext" in window)) {
    throw new Error("پخش صدای طبیعی در این مرورگر پشتیبانی نمی‌شود.");
  }

  const selectedEngine = getNaturalSpanishVoiceEngine();

  // Unlock WebAudio during the user's button interaction. This is especially
  // important in Safari on iPad, which may block playback without a gesture.
  const audioContext = getAudioContext();
  await audioContext.resume();

  if (neuralEngineModel && neuralEngineModel !== selectedEngine) {
    let previousEngine = neuralEngine;
    if (!previousEngine && neuralEnginePromise) {
      previousEngine = await neuralEnginePromise.catch(() => null);
    }
    try {
      previousEngine?.cancel();
      previousEngine?.close();
    } catch {
      // Ignore a runtime that has already been released.
    }
    neuralEngine = null;
    neuralEnginePromise = null;
    neuralEngineModel = null;
  }

  let initializationStage = "بارگذاری کتابخانهٔ گفتار";
  if (!neuralEnginePromise && !neuralEngine) {
    neuralEngineModel = selectedEngine;
    neuralEnginePromise = (async () => {
      const { FilesetResolver, TextToSpeech } =
        await import("@mediapipe/tasks-audio");
      initializationStage = "دریافت فایل‌های WASM";
      const wasmFiles = needsWasmCompatibilityBuild()
        ? {
            // The no-SIMD assets are published in Google's MediaPipe asset
            // bucket; the npm/jsDelivr package path does not serve this file.
            wasmLoaderPath:
              "https://storage.googleapis.com/mediapipe-assets/wasm/tasks/web/audio/wasm/audio_wasm_nosimd_internal.js",
            wasmBinaryPath:
              "https://storage.googleapis.com/mediapipe-assets/wasm/tasks/web/audio/wasm/audio_wasm_nosimd_internal.wasm",
          }
        : await FilesetResolver.forAudioTasks(MEDIAPIPE_WASM_URL);

      initializationStage = selectedEngine === "kokoro"
        ? "دریافت مدل Kokoro (حدود ۲۹۵ مگابایت)"
        : "دریافت مدل PocketTTS (حدود ۱۲۱ مگابایت)";
      if (selectedEngine === "kokoro") {
        const useGpu = await supportsWebGpu();
        const modelAssetPath = useGpu ? KOKORO_GPU_MODEL_URL : KOKORO_CPU_MODEL_URL;
        await verifyModelAssetAccess(modelAssetPath);
        const baseOptions = useGpu
          ? { modelAssetPath, delegate: "GPU" as const }
          : { modelAssetPath, delegate: "CPU" as const };

        return TextToSpeech.createFromOptions(wasmFiles, {
          baseOptions,
          defaultVoiceId: "ef_dora",
        });
      }

      return TextToSpeech.createFromOptions(wasmFiles, {
        baseOptions: {
          modelAssetPath: POCKET_TTS_MODEL_URL,
          delegate: "CPU",
        },
        defaultVoiceId: "lola",
        defaultLocale: "es-ES",
      });
    })();
  }

  try {
    neuralEngine = neuralEngine ?? await neuralEnginePromise!;
    try {
      window.localStorage.setItem(NATURAL_VOICE_ENABLED_KEY, "true");
    } catch {
      // The current page can still use the loaded model for this session.
    }
    return selectedEngine === "kokoro"
      ? "Kokoro · ef_dora / em_alex · español"
      : "Lola · PocketTTS · es-ES";
  } catch (error) {
    neuralEnginePromise = null;
    neuralEngineModel = null;
    const detail = describeVoiceInitializationError(error);
    console.error("Natural Spanish voice initialization failed", {
      engine: selectedEngine,
      stage: initializationStage,
      error,
    });
    throw new Error(
      `بارگیری صدای طبیعی ناموفق بود؛ مرحله: ${initializationStage}. جزئیات: ${detail || "خطای نامشخص"}`,
    );
  }
}

async function playNeuralSpanish(
  text: string,
  rate: number,
  generation: number,
  engine: NaturalSpanishVoiceEngine,
  gender: VoiceGender,
): Promise<void> {
  if (!neuralEngine) throw new Error("موتور صدای طبیعی هنوز آماده نیست.");

  const context = getAudioContext();
  if (neuralPauseRequested) {
    if (context.state === "running") await context.suspend();
  } else if (context.state === "suspended") {
    await context.resume();
  }

  try {
    const voiceId = engine === "kokoro"
      ? (gender === "female" ? "ef_dora" : "em_alex")
      : "lola";
    const result = await neuralEngine.synthesize(text, { voiceId });
    if (generation !== playbackGeneration) return;

    // Respect a pause pressed while the model was still synthesizing audio.
    if (neuralPauseRequested && context.state === "running") {
      await context.suspend();
    } else if (!neuralPauseRequested && context.state === "suspended") {
      await context.resume();
    }

    const buffer = context.createBuffer(1, result.samples.length, result.sampleRateHz);
    buffer.getChannelData(0).set(result.samples);

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = Math.max(0.65, Math.min(1.15, rate));
    source.connect(context.destination);
    activeAudioSource = source;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        source.onended = null;
        if (activeAudioSource === source) activeAudioSource = null;
        if (finishPlayback === finishCallback) finishPlayback = null;
        if (error) reject(error);
        else resolve();
      };
      const finishCallback = () => finish();
      finishPlayback = finishCallback;
      source.onended = () => finish();
      try {
        source.start();
      } catch {
        finish(new Error("پخش صدای طبیعی شروع نشد."));
      }
    });
  } catch (error) {
    if (generation !== playbackGeneration) return;
    if (activeAudioSource) {
      try { activeAudioSource.stop(); } catch { /* already stopped */ }
      activeAudioSource = null;
    }
    throw error;
  }
}

export async function speakLocalSpanish(
  text: string,
  rate = 0.92,
  gender: VoiceGender = "female",
  preferredVoiceURI?: string,
): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  await stopLocalSpanish();
  const generation = playbackGeneration;
  const selectedEngine = getNaturalSpanishVoiceEngine();

  // Kokoro has both female and male Spanish voices. PocketTTS only exposes Lola,
  // so its male lines deliberately continue using the selected device voice.
  if (
    isNaturalSpanishVoiceEnabled()
    && (selectedEngine === "kokoro" || gender === "female")
  ) {
    neuralSpeakInProgress = true;
    neuralPauseRequested = false;
    try {
      await prepareNaturalSpanishVoice();
      if (generation !== playbackGeneration) return null;
      await playNeuralSpanish(clean, rate, generation, selectedEngine, gender);
      if (generation !== playbackGeneration) return null;
      return selectedEngine === "kokoro"
        ? (gender === "female" ? "Kokoro · ef_dora · español" : "Kokoro · em_alex · español")
        : "Lola · PocketTTS · es-ES";
    } catch (error) {
      // Stop/cancel must not unexpectedly fall back and start speaking again.
      if (generation !== playbackGeneration) return null;
      console.error("Offline Spanish TTS playback failed:", error);
      throw new Error(
        error instanceof Error
          ? "صدای طبیعی پخش نشد: " + error.message
          : "صدای طبیعی پخش نشد. در تنظیمات می‌توانی به صدای دستگاه برگردی.",
      );
    } finally {
      if (generation === playbackGeneration) {
        neuralSpeakInProgress = false;
        neuralPauseRequested = false;
      }
    }
  }

  if (
    typeof window === "undefined"
    || !window.speechSynthesis
    || typeof SpeechSynthesisUtterance === "undefined"
  ) {
    throw new Error("قابلیت گفتار در این مرورگر در دسترس نیست.");
  }

  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(clean);
  const voice = chooseSpanishVoice(gender, preferredVoiceURI);
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang || "es-ES";
  utterance.rate = Math.max(0.7, Math.min(1.15, rate));
  utterance.pitch = gender === "female" ? 1.04 : 0.94;
  activeUtterance = utterance;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      utterance.onend = null;
      utterance.onerror = null;
      if (activeUtterance === utterance) activeUtterance = null;
      if (finishPlayback === finish) finishPlayback = null;
    };
    const finish = () => {
      cleanup();
      resolve();
    };
    finishPlayback = finish;
    utterance.onend = finish;
    utterance.onerror = event => {
      cleanup();
      if (event.error === "canceled" || event.error === "interrupted") resolve();
      else reject(new Error("پخش گفتار اسپانیایی ناموفق بود."));
    };
    synth.speak(utterance);
    if (synth.paused) synth.resume();
  });
  return voice?.name ?? "es-ES device voice";
}

export async function stopLocalSpanish(): Promise<void> {
  playbackGeneration += 1;
  neuralSpeakInProgress = false;
  neuralPauseRequested = false;
  const finish = finishPlayback;
  finishPlayback = null;
  activeUtterance = null;
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  try {
    neuralEngine?.cancel();
  } catch {
    // The engine may still be initializing.
  }
  const hadActiveAudioSource = activeAudioSource !== null;
  if (activeAudioSource) {
    try {
      activeAudioSource.stop();
    } catch {
      // It may already have ended.
    }
    activeAudioSource = null;
  }
  // Keep the WebAudio context warm between story sentences, but suspend
  // it when an active utterance is explicitly stopped.
  if (activeAudioContext?.state === "running" && hadActiveAudioSource) {
    await activeAudioContext.suspend().catch(() => undefined);
  }
  finish?.();
}

export function pauseLocalSpanish(): void {
  if (neuralSpeakInProgress) {
    neuralPauseRequested = true;
    if (activeAudioContext?.state === "running") {
      void activeAudioContext.suspend();
    }
    return;
  }
  if (activeAudioSource && activeAudioContext?.state === "running") {
    void activeAudioContext.suspend();
    return;
  }
  if (
    typeof window !== "undefined"
    && window.speechSynthesis
    && window.speechSynthesis.speaking
  ) {
    window.speechSynthesis.pause();
  }
}

export function resumeLocalSpanish(): void {
  if (neuralSpeakInProgress) {
    neuralPauseRequested = false;
    if (activeAudioContext?.state === "suspended") {
      void activeAudioContext.resume();
    }
    return;
  }
  if (activeAudioSource && activeAudioContext?.state === "suspended") {
    void activeAudioContext.resume();
    return;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.resume();
  }
}

export function isLocalSpanishPaused(): boolean {
  return (neuralSpeakInProgress && neuralPauseRequested)
    || (activeAudioSource !== null && activeAudioContext?.state === "suspended")
    || (typeof window !== "undefined" && !!window.speechSynthesis?.paused);
}

export function isNeuralSpeechReady(): boolean {
  return isNaturalSpanishVoiceReady();
}
