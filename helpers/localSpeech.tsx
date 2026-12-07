import { Capacitor, registerPlugin } from "@capacitor/core";

type VoiceGender = "female" | "male";

export interface NaturalVoiceDownloadProgress {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
}

let naturalVoiceProgressHandler: ((progress: NaturalVoiceDownloadProgress) => void) | null = null;

export function onNaturalVoiceDownloadProgress(
  handler: (progress: NaturalVoiceDownloadProgress) => void,
): () => void {
  naturalVoiceProgressHandler = handler;
  return () => {
    if (naturalVoiceProgressHandler === handler) naturalVoiceProgressHandler = null;
  };
}

interface NativePocketTTS {
  addListener(
    eventName: "downloadProgress",
    listener: (progress: NaturalVoiceDownloadProgress) => void,
  ): Promise<{ remove(): Promise<void> }>;
  getStatus(): Promise<{ downloaded: boolean; ready: boolean; sizeBytes: number }>;
  downloadModel(): Promise<{ downloaded: boolean; sizeBytes: number }>;
  cancelDownload(): Promise<void>;
  initialize(): Promise<{ ready: boolean; voiceId: string; locale: string }>;
  speak(options: { text: string; rate: number; voiceId: string }): Promise<void>;
  stop(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  release(): Promise<void>;
}

const NativePocketTTS = registerPlugin<NativePocketTTS>("PocketTTS");
let nativeEngineReady = false;
let nativePauseRequested = false;

type NeuralSpeechEngine = import("@mediapipe/tasks-audio").TextToSpeech;

const NATURAL_VOICE_ENABLED_KEY = "lingua-quest-natural-es-es-enabled";
const POCKET_TTS_MODEL_URL =
  "https://huggingface.co/litert-community/pocket-tts/resolve/main/pocket_tts_es_int8.litertlm";
const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@1.3.0/wasm";

let activeUtterance: SpeechSynthesisUtterance | null = null;
let finishPlayback: (() => void) | null = null;
let neuralEngine: NeuralSpeechEngine | null = null;
let neuralEnginePromise: Promise<NeuralSpeechEngine> | null = null;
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
 * The model is deliberately opt-in: the Spanish bundle is approximately 121 MB.
 * Text synthesis then runs locally, with no per-play API charge.
 * The documented Spanish (es-ES) voice in this bundle is Lola.
 */
export function isNaturalSpanishVoiceEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(NATURAL_VOICE_ENABLED_KEY) === "true";
  } catch {
    return false;
  }
}

export function isNaturalSpanishVoiceReady(): boolean {
  return nativeEngineReady || neuralEngine !== null;
}

export async function cancelNaturalSpanishVoiceDownload(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await NativePocketTTS.cancelDownload().catch(() => undefined);
  }
}

export function disableNaturalSpanishVoice(): void {
  try {
    window.localStorage.setItem(NATURAL_VOICE_ENABLED_KEY, "false");
  } catch {
    // The device may block local storage; the in-memory preference still changes.
  }
}

export async function prepareNaturalSpanishVoice(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const progressListener = await NativePocketTTS.addListener("downloadProgress", progress => {
      naturalVoiceProgressHandler?.(progress);
    });
    try {
      const status = await NativePocketTTS.getStatus();
      if (!status.downloaded) await NativePocketTTS.downloadModel();
      const refreshed = await NativePocketTTS.getStatus();
      if (!refreshed.ready) await NativePocketTTS.initialize();
      nativeEngineReady = true;
    } finally {
      await progressListener.remove();
    }
    try {
      window.localStorage.setItem(NATURAL_VOICE_ENABLED_KEY, "true");
    } catch {
      // The native engine remains available for this session.
    }
    return "Lola · PocketTTS · es-ES";
  }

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

  if (!neuralEnginePromise && !neuralEngine) {
    neuralEnginePromise = (async () => {
      const { FilesetResolver, TextToSpeech } =
        await import("@mediapipe/tasks-audio");
      const wasmFiles = await FilesetResolver.forAudioTasks(MEDIAPIPE_WASM_URL);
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
    return "Lola · PocketTTS · es-ES";
  } catch (error) {
    neuralEnginePromise = null;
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
): Promise<void> {
  if (!neuralEngine) throw new Error("موتور صدای طبیعی هنوز آماده نیست.");

  const context = getAudioContext();
  if (neuralPauseRequested) {
    if (context.state === "running") await context.suspend();
  } else if (context.state === "suspended") {
    await context.resume();
  }

  try {
    const result = await neuralEngine.synthesize(text, { voiceId: "lola" });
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

  // Lola is the documented Spanish (Spain) voice in this offline model.
  // Male dialogue lines continue using the selected es-ES device voice.
  if (isNaturalSpanishVoiceEnabled() && gender === "female" && Capacitor.isNativePlatform()) {
    nativePauseRequested = false;
    await prepareNaturalSpanishVoice();
    if (generation !== playbackGeneration) return null;
    await NativePocketTTS.speak({ text: clean, rate, voiceId: "lola" });
    if (generation !== playbackGeneration) return null;
    return "Lola · PocketTTS · es-ES";
  }

  if (isNaturalSpanishVoiceEnabled() && gender === "female") {
    neuralSpeakInProgress = true;
    neuralPauseRequested = false;
    try {
      await prepareNaturalSpanishVoice();
      if (generation !== playbackGeneration) return null;
      await playNeuralSpanish(clean, rate, generation);
      if (generation !== playbackGeneration) return null;
      return "Lola · PocketTTS · es-ES";
    } catch (error) {
      // Stop/cancel must not unexpectedly fall back and start speaking again.
      if (generation !== playbackGeneration) return null;
      // Do not silently claim Lola is playing when device speech took over.
      console.error("PocketTTS playback failed:", error);
      throw new Error(
        error instanceof Error
          ? `صدای طبیعی Lola پخش نشد: ${error.message}`
          : "صدای طبیعی Lola پخش نشد. در تنظیمات می‌توانی به صدای دستگاه برگردی.",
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
  nativePauseRequested = false;
  if (Capacitor.isNativePlatform()) {
    await NativePocketTTS.stop().catch(() => undefined);
  }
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
  if (Capacitor.isNativePlatform() && nativeEngineReady) {
    nativePauseRequested = true;
    void NativePocketTTS.pause();
    return;
  }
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
  if (Capacitor.isNativePlatform() && nativeEngineReady) {
    nativePauseRequested = false;
    void NativePocketTTS.resume();
    return;
  }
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
  return (Capacitor.isNativePlatform() && nativePauseRequested)
    || (neuralSpeakInProgress && neuralPauseRequested)
    || (activeAudioSource !== null && activeAudioContext?.state === "suspended")
    || (typeof window !== "undefined" && !!window.speechSynthesis?.paused);
}

export function isNeuralSpeechReady(): boolean {
  return isNaturalSpanishVoiceReady();
}
