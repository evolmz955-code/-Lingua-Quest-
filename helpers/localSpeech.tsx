type VoiceGender = "female" | "male";
export type NaturalVoiceModel = "pocket" | "kokoro";

type NeuralSpeechEngine = import("@mediapipe/tasks-audio").TextToSpeech;

const NATURAL_VOICE_ENABLED_KEY = "lingua-quest-natural-es-es-enabled";
const NATURAL_VOICE_MODEL_KEY = "lingua-quest-natural-es-model";
const POCKET_TTS_MODEL_URL =
  "https://huggingface.co/litert-community/pocket-tts/resolve/main/pocket_tts_es_int8.litertlm";
const KOKORO_GPU_MODEL_URL =
  "https://huggingface.co/litert-community/Kokoro-82M/resolve/main/kokoro_int8_gpu_fp16.litertlm";
const KOKORO_CPU_MODEL_URL =
  "https://huggingface.co/litert-community/Kokoro-82M/resolve/main/kokoro_int8_fp16.litertlm";
const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@1.3.0/wasm";

let activeUtterance: SpeechSynthesisUtterance | null = null;
let finishPlayback: (() => void) | null = null;
let neuralEngine: NeuralSpeechEngine | null = null;
let neuralEnginePromise: Promise<NeuralSpeechEngine> | null = null;
let neuralEngineModel: NaturalVoiceModel | null = null;
let neuralEngineDelegate: "GPU" | "CPU" = "CPU";
let activeAudioContext: AudioContext | null = null;
let activeAudioSource: AudioBufferSourceNode | null = null;
let playbackGeneration = 0;
let neuralSpeakInProgress = false;
let neuralPauseRequested = false;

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

/**
 * Kokoro is the experimental default for new installs. Existing users who had
 * PocketTTS enabled keep Lola until they explicitly choose another model.
 */
export function getNaturalSpanishVoiceModel(): NaturalVoiceModel {
  if (typeof window === "undefined") return "kokoro";
  try {
    const saved = window.localStorage.getItem(NATURAL_VOICE_MODEL_KEY);
    if (saved === "pocket" || saved === "kokoro") return saved;
    return window.localStorage.getItem(NATURAL_VOICE_ENABLED_KEY) === "true"
      ? "pocket"
      : "kokoro";
  } catch {
    return "kokoro";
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

async function hasWebGpuAdapter(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const gpu = (navigator as Navigator & {
    gpu?: { requestAdapter?: () => Promise<unknown> };
  }).gpu;
  if (!gpu?.requestAdapter) return false;
  try {
    return Boolean(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

export async function prepareNaturalSpanishVoice(
  model: NaturalVoiceModel = getNaturalSpanishVoiceModel(),
): Promise<string> {
  if (typeof window === "undefined" || typeof WebAssembly === "undefined") {
    throw new Error("مرورگر این دستگاه از موتور گفتار عصبی پشتیبانی نمی‌کند.");
  }
  if (!("AudioContext" in window)) {
    throw new Error("پخش صدای طبیعی در این مرورگر پشتیبانی نمی‌شود.");
  }

  // Unlock WebAudio during the user's button interaction. This is especially
  // important in Safari on iPad, which may block playback without a gesture.
  const audioContext = getAudioContext();
  await audioContext.resume();

  // Only keep one large neural model resident at a time. This matters on iPad:
  // loading both 121 MB PocketTTS and 295 MB Kokoro together wastes memory.
  if (neuralEngineModel && neuralEngineModel !== model) {
    let previousEngine = neuralEngine;
    if (!previousEngine && neuralEnginePromise) {
      previousEngine = await neuralEnginePromise.catch(() => null);
    }
    try {
      previousEngine?.cancel();
      previousEngine?.close();
    } catch {
      // The old engine may already have been disposed.
    }
    neuralEngine = null;
    neuralEnginePromise = null;
    neuralEngineModel = null;
    neuralEngineDelegate = "CPU";
  }

  if (!neuralEnginePromise && !neuralEngine) {
    neuralEngineModel = model;
    neuralEnginePromise = (async () => {
      const { FilesetResolver, TextToSpeech } =
        await import("@mediapipe/tasks-audio");
      const wasmFiles = await FilesetResolver.forAudioTasks(MEDIAPIPE_WASM_URL);
      const useKokoroGpu = model === "kokoro" && await hasWebGpuAdapter();
      neuralEngineDelegate = useKokoroGpu ? "GPU" : "CPU";
      const modelAssetPath = model === "pocket"
        ? POCKET_TTS_MODEL_URL
        : useKokoroGpu
          ? KOKORO_GPU_MODEL_URL
          : KOKORO_CPU_MODEL_URL;
      const options = {
        baseOptions: {
          modelAssetPath,
          delegate: useKokoroGpu ? "GPU" as const : "CPU" as const,
        },
        defaultVoiceId: model === "kokoro" ? "ef_dora" : "lola",
        ...(model === "pocket" ? { defaultLocale: "es-ES" } : {}),
      };
      return TextToSpeech.createFromOptions(wasmFiles, options);
    })();
  }

  try {
    neuralEngine = neuralEngine ?? await neuralEnginePromise!;
    neuralEngineModel = model;
    try {
      window.localStorage.setItem(NATURAL_VOICE_ENABLED_KEY, "true");
      window.localStorage.setItem(NATURAL_VOICE_MODEL_KEY, model);
    } catch {
      // The current page can still use the loaded model for this session.
    }
    if (model === "kokoro") {
      return `Kokoro · Dora / Alex · es · ${neuralEngineDelegate}`;
    }
    return "Lola · PocketTTS · es-ES";
  } catch (error) {
    neuralEnginePromise = null;
    neuralEngineModel = null;
    neuralEngine = null;
    neuralEngineDelegate = "CPU";
    throw new Error(
      error instanceof Error
        ? `بارگیری صدای طبیعی ناموفق بود: ${error.message}`
        : "بارگیری صدای طبیعی ناموفق بود.",
    );
  }
}

async function playNeuralSpanish(
  text: string,
  rate: number,
  generation: number,
  voiceId: string,
): Promise<void> {
  if (!neuralEngine) throw new Error("موتور صدای طبیعی هنوز آماده نیست.");

  const context = getAudioContext();
  if (neuralPauseRequested) {
    if (context.state === "running") await context.suspend();
  } else if (context.state === "suspended") {
    await context.resume();
  }

  try {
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

  // Kokoro provides offline female and male Spanish voices. PocketTTS Lola
  // remains available as the es-ES-labelled female alternative.
  const selectedModel = getNaturalSpanishVoiceModel();
  const useNeuralVoice = isNaturalSpanishVoiceEnabled()
    && (selectedModel === "kokoro" || gender === "female");
  if (useNeuralVoice) {
    neuralSpeakInProgress = true;
    neuralPauseRequested = false;
    const voiceId = selectedModel === "kokoro"
      ? gender === "female" ? "ef_dora" : "em_alex"
      : "lola";
    try {
      await prepareNaturalSpanishVoice(selectedModel);
      if (generation !== playbackGeneration) return null;
      await playNeuralSpanish(clean, rate, generation, voiceId);
      if (generation !== playbackGeneration) return null;
      return selectedModel === "kokoro"
        ? `Kokoro · ${gender === "female" ? "Dora" : "Alex"} · es`
        : "Lola · PocketTTS · es-ES";
    } catch (error) {
      // Stop/cancel must not unexpectedly fall back and start speaking again.
      if (generation !== playbackGeneration) return null;
      console.error(`${selectedModel} playback failed:`, error);
      throw new Error(
        error instanceof Error
          ? `پخش صدای طبیعی ناموفق بود: ${error.message}`
          : "صدای طبیعی پخش نشد. در تنظیمات می‌توانی مدل دیگر یا صدای دستگاه را انتخاب کنی.",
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
