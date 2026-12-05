type VoiceGender = "female" | "male";

let activeUtterance: SpeechSynthesisUtterance | null = null;
let finishPlayback: (() => void) | null = null;

function chooseSpanishVoice(gender: VoiceGender, preferredVoiceURI?: string): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !window.speechSynthesis) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (preferredVoiceURI) {
    const preferred = voices.find(voice => voice.voiceURI === preferredVoiceURI);
    if (preferred) return preferred;
  }
  const spanish = voices.filter(voice => voice.lang.toLowerCase().replace(/_/g, "-").startsWith("es"));
  const spain = spanish.filter(voice => voice.lang.toLowerCase().replace(/_/g, "-") === "es-es");
  const candidates = spain.length ? spain : spanish;
  const qualityScore = (voice: SpeechSynthesisVoice) =>
    (/(neural|natural|enhanced|premium)/i.test(voice.name) ? 30 : 0)
    + (!voice.localService ? 8 : 0)
    + (/(google|microsoft)/i.test(voice.name) ? 4 : 0);
  const genderPattern = gender === "female"
    ? /(female|woman|mujer|monica|helena|laura|lucia|elena)/i
    : /(male|man|hombre|jorge|pablo|diego|alvaro|raul)/i;
  return [...candidates].sort((a, b) => qualityScore(b) - qualityScore(a))
    .find(voice => genderPattern.test(voice.name))
    ?? [...candidates].sort((a, b) => qualityScore(b) - qualityScore(a))[0];
}

export async function speakLocalSpanish(
  text: string,
  rate = 0.92,
  gender: VoiceGender = "female",
  preferredVoiceURI?: string,
): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  if (typeof window === "undefined" || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
    throw new Error("قابلیت گفتار در این مرورگر در دسترس نیست.");
  }
  await stopLocalSpanish();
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
    const finish = () => { cleanup(); resolve(); };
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
  if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  finish?.();
}

export function pauseLocalSpanish(): void {
  if (typeof window !== "undefined" && window.speechSynthesis && window.speechSynthesis.speaking) {
    window.speechSynthesis.pause();
  }
}

export function resumeLocalSpanish(): void {
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.resume();
  }
}

export function isLocalSpanishPaused(): boolean {
  return typeof window !== "undefined" && !!window.speechSynthesis?.paused;
}

export function isNeuralSpeechReady(): boolean {
  return typeof window !== "undefined" && !!window.speechSynthesis;
}
