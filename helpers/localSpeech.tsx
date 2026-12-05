type VoiceGender = "female" | "male";
export type NaturalSpanishVoiceId = "lola" | "alba";

type NeuralSpeechEngine = import("@mediapipe/tasks-audio").TextToSpeech;

const NATURAL_VOICE_ENABLED_KEY = "lingua-quest-natural-es-es-enabled";
const NATURAL_VOICE_ID_KEY = "lingua-quest-natural-es-es-voice";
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
 * The model is deliberately opt-in: it downloads approximately 126 MB the
 * first time. Text synthesis then runs locally, with no per-play API charge.
 * Spanish (es-ES) voice IDs: Lola (default) and Alba.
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
  return neuralEngine !== null;
}

export function getNaturalSpanishVoiceId(): NaturalSpanishVoiceId {
  if (typeof window === "undefined") return "lola";
  try {
    return window.localStorage.getItem(NATURAL_VOICE_ID_KEY) === "alba" ? "alba" : "lola";
  } catch {
    return "lola";
  }
}

export function setNaturalSpanishVoiceId(voiceId: NaturalSpanishVoiceId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NATURAL_VOICE_ID_KEY, voiceId);
  } catch {
    // Voice choice still applies to the current session via the next read.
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
  if (typeof window === "undefined" || typeof WebAssembly === "undefined") {
    throw new Error("مرورگر این دستگاه از موتور گفتار عصبی پشتیبانی نمی‌کند.");
  }
  if (!("AudioContext" in window)) {
    throw new Error("پخش صدای طبیعی در این مرورگر پشتیبانی نمی‌شود.");
  }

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
        defaultVoiceId: getNaturalSpanishVoiceId(),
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
    return `${getNaturalSpanishVoiceId() === "lola" ? "Lola" : "Alba"} · PocketTTS · es-ES`;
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
): Promise<void> {
  if (!neuralEngine) throw new Error("موتور صدای طبیعی هنوز آماده نیست.");

  const context = new AudioContext();
  activeAudioContext = context;
  await context.resume();

  try {
    const result = await neuralEngine.synthesize(text, {
      voiceId: getNaturalSpanishVoiceId(),
    });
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
        if (activeAudioContext === context) activeAudioContext = null;
        void context.close().catch(() => undefined);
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
    if (activeAudioContext === context) activeAudioContext = null;
    await context.close().catch(() => undefined);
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

  // Lola is the high-quality Castilian Spanish voice in the offline model.
  // The model currently ships one Spanish female voice; male dialogue lines
  // therefore continue using the selected es-ES device voice.
  if (isNaturalSpanishVoiceEnabled() && gender === "female") {
    try {
      await prepareNaturalSpanishVoice();
      await playNeuralSpanish(clean, rate);
      return `${getNaturalSpanishVoiceId() === "lola" ? "Lola" : "Alba"} · PocketTTS · es-ES`;
    } catch (error) {
      // A device voice remains available if the neural model cannot initialize.
      console.warn("PocketTTS unavailable; using device speech:", error);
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
  if (activeAudioSource) {
    try {
      activeAudioSource.stop();
    } catch {
      // It may already have ended.
    }
    activeAudioSource = null;
  }
  if (activeAudioContext && activeAudioContext.state !== "closed") {
    const context = activeAudioContext;
    activeAudioContext = null;
    await context.close().catch(() => undefined);
  }
  finish?.();
}

export function pauseLocalSpanish(): void {
  if (activeAudioContext?.state === "running") {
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
  if (activeAudioContext?.state === "suspended") {
    void activeAudioContext.resume();
    return;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.resume();
  }
}

export function isLocalSpanishPaused(): boolean {
  return activeAudioContext?.state === "suspended"
    || (typeof window !== "undefined" && !!window.speechSynthesis?.paused);
}

export function isNeuralSpeechReady(): boolean {
  return typeof window !== "undefined" && !!window.speechSynthesis;
}
