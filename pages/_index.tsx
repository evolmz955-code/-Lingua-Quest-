import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BookOpen, Brain, Check, ChevronLeft, ChevronRight, Compass, Flame, Gamepad2, Headphones, Languages, Leaf, Map, MessageCircle, Mic, Plus, Search, Settings, Sparkles, Star, Target, Trophy, Volume2, X, WandSparkles } from "lucide-react";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { useAuth } from "../helpers/useAuth";
import { getVocabulary } from "../endpoints/vocabulary_GET.schema";
import { postVocabulary } from "../endpoints/vocabulary_POST.schema";
import styles from "./_index.module.css";
import grammarStyles from "./grammar.module.css";
import chatStyles from "./dialogue.module.css";
import { getChatConversations } from "../endpoints/chat/conversations_GET.schema";
import { getChatHistory, type ChatMessage } from "../endpoints/chat/history_GET.schema";
import { postChatSend } from "../endpoints/chat/send_POST.schema";
import StoryLibrary from "../components/StoryLibrary";
import VerbConjugator from "../components/VerbConjugator";
import PdfLearningImporter from "../components/PdfLearningImporter";
import SessionReview from "../components/SessionReview";
import mascotStyles from "../components/MascotCompanions.module.css";
import layoutStyles from "../components/NavigationOverrides.module.css";
import { speakLocalSpanish, stopLocalSpanish, pauseLocalSpanish, resumeLocalSpanish } from "../helpers/localSpeech";

type Word = { id: number | string; spanish: string; persian: string; english?: string | null; example: string; tag: string; nextReviewAt?: Date };
type UiLanguage = "fa" | "en" | "es";

const getPreferredSpanishVoices = (voices: SpeechSynthesisVoice[]) => voices
  .filter(voice => voice.lang.toLowerCase().startsWith("es"))
  .sort((a, b) => {
    const score = (voice: SpeechSynthesisVoice) => {
      const language = voice.lang.toLowerCase().replace(/_/g, "-");
      const name = voice.name.toLowerCase();
      return (language === "es-es" ? 20 : 0)
        + (/(neural|natural|enhanced|premium)/.test(name) ? 15 : 0)
        + (/(google|microsoft)/.test(name) ? 5 : 0)
        + (!voice.localService ? 2 : 0);
    };
    return score(b) - score(a);
  });

const getPreferredSpanishVoice = (voices: SpeechSynthesisVoice[]) => getPreferredSpanishVoices(voices)[0];

const starterWords: Word[] = [
  { id: 1, spanish: "aprovechar", persian: "استفاده کردن / بهره بردن", example: "Quiero aprovechar el tiempo.", tag: "افعال" },
  { id: 2, spanish: "la tranquilidad", persian: "آرامش", example: "Me gusta la tranquilidad del campo.", tag: "اسم‌ها" },
  { id: 3, spanish: "aunque", persian: "اگرچه / با اینکه", example: "Aunque llueva, voy a salir.", tag: "اتصال‌دهنده‌ها" },
  { id: 4, spanish: "¡Qué guay!", persian: "چه باحال!", example: "¡Qué guay tu nuevo dibujo!", tag: "Slang · اسپانیا" },
  { id: 5, spanish: "molar", persian: "باحال بودن / خوش آمدن", example: "Esta canción mola muchísimo.", tag: "Slang · اسپانیا" },
  { id: 6, spanish: "currar", persian: "کار کردن (خودمانی)", example: "Mañana tengo que currar.", tag: "Slang · اسپانیا" },
  { id: 7, spanish: "estar hecho polvo", persian: "حسابی خسته و داغون بودن", example: "Estoy hecha polvo después del viaje.", tag: "Slang · اسپانیا" },
  { id: 8, spanish: "en plan", persian: "مثلاً / یه جورایی (وابسته به بافت)", example: "Estaba en plan: no me lo puedo creer.", tag: "Slang · اسپانیا" },
  { id: 9, spanish: "tío / tía", persian: "رفیق / بابا (خطاب خودمانی)", example: "Tía, ¡qué sorpresa!", tag: "Slang · اسپانیا" },
  { id: 10, spanish: "flipar", persian: "شگفت‌زده شدن / کف کردن", example: "Vas a flipar con esta película.", tag: "Slang · اسپانیا" },
  { id: 11, spanish: "vale", persian: "باشه / قبوله", example: "Vale, nos vemos a las ocho.", tag: "Slang · اسپانیا" },
];

const includeStarterSlang = (saved: Word[]) => [...saved, ...starterWords.filter(word => word.tag.includes("Slang") && !saved.some(item => item.spanish === word.spanish))];

const defaultStudioScript = "A: ¡Buenas! ¿Qué tal ha ido el día?\nB: Muy bien, gracias. He estado estudiando español.\nA: ¡Qué bien! ¿Quieres tomar un café?";
const defaultStudioAudio = {
  url: "/_cdn/static/lingua-quest-studio-default.wav",
  segments: [
    { dialogue_input_index: 0, start_time_seconds: 0, end_time_seconds: 1.6 },
    { dialogue_input_index: 1, start_time_seconds: 2.1, end_time_seconds: 4.8 },
    { dialogue_input_index: 2, start_time_seconds: 5.5, end_time_seconds: 7.0 },
  ],
};

const navItems = [
  { id: "home", label: "خانه", icon: Compass },
  { id: "words", label: "گنجینه واژگان", icon: BookOpen },
  { id: "games", label: "بازی‌ها", icon: Gamepad2 },
  { id: "grammar", label: "آکادمی گرامر", icon: Brain },
  { id: "dialogue", label: "استودیو مکالمه", icon: MessageCircle },
  { id: "audio", label: "ابزارهای صدا", icon: Headphones },
  { id: "stories", label: "کتابخانه", icon: BookOpen },
];

const navigationLabels: Record<UiLanguage, Record<string, string>> = {
  fa: { home: "خانه", words: "گنجینه واژگان", games: "بازی‌ها", grammar: "آکادمی گرامر", dialogue: "استودیو مکالمه", audio: "ابزارهای صدا", stories: "کتابخانه", settings: "تنظیمات" },
  en: { home: "Home", words: "Vocabulary", games: "Games", grammar: "Grammar", dialogue: "Conversation", audio: "Audio lab", stories: "Library", settings: "Settings" },
  es: { home: "Inicio", words: "Vocabulario", games: "Juegos", grammar: "Gramática", dialogue: "Conversación", audio: "Audio", stories: "Biblioteca", settings: "Ajustes" },
};

const grammarLessons = [
  { id: "past", title: "Pretérito perfecto یا indefinido", subtitle: "انتخاب زمان گذشته در اسپانیای امروز", duration: "۱۲ دقیقه", rule: "اگر بازهٔ زمانی هنوز ادامه دارد یا نتیجه به اکنون وصل است، معمولاً از pretérito perfecto استفاده می‌کنیم. برای زمان تمام‌شده مثل ayer یا el año pasado، از indefinido استفاده می‌کنیم.", examples: [{ es: "Hoy he estudiado español.", fa: "امروز اسپانیایی خوانده‌ام. (امروز هنوز تمام نشده)" }, { es: "Ayer estudié español.", fa: "دیروز اسپانیایی خواندم. (دیروز تمام شده)" }], question: "Ayer yo _____ una película española.", options: ["he visto", "vi", "veo"], answer: "vi", explanation: "Ayer یک زمان مشخص و تمام‌شده است؛ پس pretérito indefinido می‌آید: vi." },
  { id: "serestar", title: "Ser و Estar", subtitle: "هویت، ویژگی، حالت و مکان", duration: "۱۰ دقیقه", rule: "Ser برای هویت، شغل، ملیت، ویژگی و زمان به کار می‌رود. Estar برای حالت موقت، احساس، موقعیت مکانی و نتیجهٔ یک عمل استفاده می‌شود.", examples: [{ es: "Zara es artista.", fa: "زارا هنرمند است. (هویت/شغل)" }, { es: "Hoy estoy cansada.", fa: "امروز خسته‌ام. (حالت فعلی)" }], question: "Madrid _____ en España.", options: ["es", "está", "hay"], answer: "está", explanation: "برای موقعیت مکانی شهرها از estar استفاده می‌کنیم: Madrid está en España." },
  { id: "connectors", title: "Conectores", subtitle: "روان‌تر و طبیعی‌تر حرف بزن", duration: "۱۵ دقیقه", rule: "Además برای اضافه کردن نکته، sin embargo برای تضاد، aunque برای با وجود اینکه، و por eso برای نتیجه به کار می‌روند. این واژه‌ها رابطهٔ منطقی جمله‌ها را روشن می‌کنند.", examples: [{ es: "Quiero viajar; sin embargo, no tengo dinero.", fa: "می‌خواهم سفر کنم؛ با این حال پول ندارم." }, { es: "Estudio español porque quiero vivir en España.", fa: "اسپانیایی می‌خوانم چون می‌خواهم در اسپانیا زندگی کنم." }], question: "No tengo mucho tiempo; _____, voy a practicar diez minutos.", options: ["sin embargo", "por eso", "además"], answer: "sin embargo", explanation: "اینجا تضاد داریم: وقت زیادی ندارم، با این حال ده دقیقه تمرین می‌کنم." },
  { id: "prepositions-place", title: "حروف اضافهٔ مکان: a, en, de", subtitle: "مقصد، موقعیت و مبدأ", duration: "۱۰ دقیقه", rule: "a جهت یا مقصد را نشان می‌دهد؛ en مکانِ قرارگرفتن را می‌رساند؛ de مبدأ یا تعلق را بیان می‌کند.", examples: [{ es: "Mañana voy a Valencia.", fa: "فردا به والنسیا می‌روم." }, { es: "Estoy en Madrid y vuelvo de Toledo.", fa: "در مادرید هستم و از تولدو برمی‌گردم." }], question: "Este verano viajamos _____ España.", options: ["a", "en", "de"], answer: "a", explanation: "برای مقصد حرکت از a استفاده می‌کنیم: viajar a España." },
  { id: "prepositions-time", title: "حروف اضافهٔ زمان", subtitle: "desde، hasta و durante", duration: "۹ دقیقه", rule: "desde نقطهٔ شروع، hasta نقطهٔ پایان و durante مدتِ انجام کار را نشان می‌دهد.", examples: [{ es: "Estudio español desde enero.", fa: "از ژانویه اسپانیایی می‌خوانم." }, { es: "He estudiado durante una hora.", fa: "به مدت یک ساعت درس خوانده‌ام." }], question: "He vivido aquí _____ 2022.", options: ["desde", "durante", "hasta"], answer: "desde", explanation: "برای بیان نقطهٔ شروع از desde استفاده می‌کنیم." },
  { id: "por-para", title: "Por و Para", subtitle: "علت، هدف، مسیر و گیرنده", duration: "۱۲ دقیقه", rule: "para اغلب هدف، مقصد یا گیرنده را نشان می‌دهد؛ por برای علت، مسیر، مدت یا وسیله به کار می‌رود.", examples: [{ es: "Estudio para el examen.", fa: "برای امتحان درس می‌خوانم. (هدف)" }, { es: "Lo hice por ti.", fa: "این کار را به خاطر تو انجام دادم. (علت)" }], question: "Este regalo es _____ ti.", options: ["por", "para", "de"], answer: "para", explanation: "گیرندهٔ هدیه مشخص است؛ برای گیرنده از para استفاده می‌کنیم." },
  { id: "porque", title: "Porque و Por qué", subtitle: "دلیل گفتن یا دلیل پرسیدن", duration: "۱۱ دقیقه", rule: "porque برای بیان دلیل و por qué برای پرسیدن دلیل به کار می‌رود. شکل el porqué اسم است و به معنی علت است.", examples: [{ es: "No salgo porque llueve.", fa: "بیرون نمی‌روم چون باران می‌بارد." }, { es: "¿Por qué estudias español?", fa: "چرا اسپانیایی می‌خوانی؟" }], question: "¿_____ no has venido?", options: ["Porque", "Por qué", "El porqué"], answer: "Por qué", explanation: "در سؤال مستقیمِ چرا، por qué را جدا می‌نویسیم." },
  { id: "subjunctive", title: "آشنایی با Subjuntivo", subtitle: "خواستن، احساس و تردید", duration: "۱۴ دقیقه", rule: "پس از عبارت‌هایی که خواسته، احساس، توصیه یا تردید را بیان می‌کنند، اغلب subjuntivo می‌آید؛ مثل quiero que و espero que.", examples: [{ es: "Espero que tengas un buen día.", fa: "امیدوارم روز خوبی داشته باشی." }, { es: "Quiero que vengas conmigo.", fa: "می‌خواهم با من بیایی." }], question: "Espero que _____ pronto.", options: ["vienes", "vengas", "vendrás"], answer: "vengas", explanation: "Espero que بیانگر امید است؛ پس از subjuntivo استفاده می‌کنیم: vengas." },
  { id: "imperative", title: "امر مثبت و منفی", subtitle: "درخواست و دستور طبیعی", duration: "۱۳ دقیقه", rule: "امر مثبت tú در افعال باقاعده معمولاً از شکل سوم‌شخص مفرد حال می‌آید: habla, come, vive. امر منفی از subjuntivo استفاده می‌کند: no hables, no comas, no vivas.", examples: [{ es: "Habla más despacio, por favor.", fa: "لطفاً آهسته‌تر صحبت کن." }, { es: "No te preocupes.", fa: "نگران نباش." }], question: "No _____ tan rápido.", options: ["habla", "hables", "hablas"], answer: "hables", explanation: "امر منفی tú از subjuntivo می‌آید: no hables." },
];

const moreGrammarLessons = [
  { id: "articles", title: "Artículos y género", subtitle: "el, la, los, las و حالت‌های نامعین", duration: "۸ دقیقه", rule: "در اسپانیایی اسم‌ها جنس دستوری دارند. معمولاً اسم‌های پایان‌یافته به -o مذکر و -a مؤنث‌اند، اما استثناها را باید همراه اسم یاد گرفت. حرف تعریف با جنس و شمار اسم هماهنگ می‌شود.", examples: [{ es: "La artista vive en una ciudad pequeña.", fa: "آن هنرمند در شهری کوچک زندگی می‌کند." }, { es: "Tengo unos libros y unas revistas.", fa: "چند کتاب و چند مجله دارم." }], question: "_____ problema es complicado.", options: ["La", "El", "Una"], answer: "El", explanation: "Problema با اینکه به a ختم می‌شود، مذکر است: el problema." },
  { id: "hay-estar", title: "Hay در برابر Estar", subtitle: "وجود داشتن یا مکان چیزی", duration: "۹ دقیقه", rule: "Hay برای معرفی وجود چیزی به کار می‌رود؛ estar برای گفتن مکان یا وضعیت چیزی که مشخص است. معمولاً hay با اسم نامعین و estar با اسم مشخص می‌آید.", examples: [{ es: "Hay una farmacia cerca.", fa: "یک داروخانه در نزدیکی هست." }, { es: "La farmacia está al lado del banco.", fa: "آن داروخانه کنار بانک است." }], question: "En mi barrio _____ dos parques.", options: ["están", "hay", "son"], answer: "hay", explanation: "اینجا وجود دو پارک را معرفی می‌کنیم؛ پس hay درست است." },
  { id: "gustar", title: "ساختار Gustar", subtitle: "چیزی که به دلم می‌نشیند", duration: "۱۰ دقیقه", rule: "در ساختار gustar، چیزی که دوست داشته می‌شود فاعل دستوری است. برای یک چیز یا مصدر از gusta و برای چند چیز از gustan استفاده می‌کنیم؛ ضمیر مفعولی غیرمستقیم هم لازم است.", examples: [{ es: "Me gusta pintar por la noche.", fa: "دوست دارم شب‌ها نقاشی کنم." }, { es: "A mis amigos les gustan las películas de fantasía.", fa: "دوستانم فیلم‌های فانتزی را دوست دارند." }], question: "A Zara le _____ los animales.", options: ["gusta", "gustan", "gustas"], answer: "gustan", explanation: "فاعل دستوری los animales جمع است؛ بنابراین gustan می‌آید." },
  { id: "imperfecto-indefinido", title: "Imperfecto یا Indefinido", subtitle: "پس‌زمینه و عادت در برابر رویداد کامل", duration: "۱۴ دقیقه", rule: "Imperfecto برای عادت‌ها، توصیف‌ها و شرایط در گذشته است. Indefinido برای رویدادی است که به‌عنوان اتفاقی کامل و محدود روایت می‌شود.", examples: [{ es: "De pequeña dibujaba todos los días.", fa: "در کودکی هر روز نقاشی می‌کشیدم. (عادت)" }, { es: "Ayer dibujé un retrato.", fa: "دیروز یک پرتره کشیدم. (اتفاق کامل)" }], question: "Cuando era niña, _____ mucho.", options: ["dibujé", "dibujaba", "he dibujado"], answer: "dibujaba", explanation: "وقتی دربارهٔ عادت یا وضعیت تکراری در گذشته حرف می‌زنیم، imperfecto می‌آید." },
  { id: "pronouns", title: "ضمیرهای مفعولی مستقیم و غیرمستقیم", subtitle: "lo, la, le, los و las", duration: "۱۳ دقیقه", rule: "ضمیر مستقیم جای چیزی یا کسی را می‌گیرد که عمل مستقیماً روی آن انجام می‌شود؛ ضمیر غیرمستقیم گیرنده یا ذی‌نفع را نشان می‌دهد. در ترکیب le/les + lo/la/los/las، شکل le به se تبدیل می‌شود.", examples: [{ es: "¿Has visto el libro? Sí, lo he visto.", fa: "کتاب را دیده‌ای؟ بله، آن را دیده‌ام." }, { es: "Le doy el regalo a Ana → Se lo doy.", fa: "هدیه را به آنا می‌دهم ← آن را به او می‌دهم." }], question: "Doy el libro a Ana: _____ lo doy.", options: ["Le", "Se", "La"], answer: "Se", explanation: "وقتی le کنار lo می‌آید، برای جلوگیری از تکرار آوایی به se تبدیل می‌شود." },
  { id: "conditional", title: "Condicional simple", subtitle: "فرض، ادب و احتمال", duration: "۱۲ دقیقه", rule: "Condicional simple با افزودن پسوندهای -ía, -ías, -ía, -íamos, -íais, -ían به مصدر ساخته می‌شود. برای درخواست مؤدبانه و موقعیت فرضی کاربرد دارد.", examples: [{ es: "Me gustaría estudiar en España.", fa: "دوست داشتم در اسپانیا تحصیل کنم." }, { es: "¿Podrías hablar más despacio?", fa: "ممکن است آهسته‌تر صحبت کنی؟" }], question: "Yo _____ viajar más si tuviera tiempo.", options: ["viajaré", "viajaría", "viajaba"], answer: "viajaría", explanation: "برای نتیجهٔ فرضی از condicional simple استفاده می‌کنیم: viajaría." },
];

export default function HomePage() {
  const [active, setActive] = useState("home");
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>("fa");
  const [words, setWords] = useState<Word[]>(starterWords);
  const [showAdd, setShowAdd] = useState(false);
  const [newSpanish, setNewSpanish] = useState("");
  const [newPersian, setNewPersian] = useState("");
  const [newEnglish, setNewEnglish] = useState("");
  const [newExample, setNewExample] = useState("");
  const [search, setSearch] = useState("");
  const [wordCategory, setWordCategory] = useState<"all" | "slang">("all");
  const [gameIndex, setGameIndex] = useState(0);
  const [gameRevealed, setGameRevealed] = useState(false);
  const [gameMode, setGameMode] = useState<"matching" | "quiz" | "typing" | "cloze">("quiz");
  const [gameAnswer, setGameAnswer] = useState("");
  const [gameFeedback, setGameFeedback] = useState("");
  const [gameScore, setGameScore] = useState(0);
  const [selectedGrammar, setSelectedGrammar] = useState<string | null>(null);
  const [grammarAnswer, setGrammarAnswer] = useState("");
  const [grammarChecked, setGrammarChecked] = useState(false);
  const [completedGrammar, setCompletedGrammar] = useState<string[]>([]);
  const [chatConversationId, setChatConversationId] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatStatus, setChatStatus] = useState("idle");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatListening, setChatListening] = useState(false);
  const [chatSpeechLanguage, setChatSpeechLanguage] = useState<"es-ES" | "fa-IR">("es-ES");
  const [chatTranslations, setChatTranslations] = useState<Record<string, string>>({});
  const [chatTranslationBusy, setChatTranslationBusy] = useState<string | null>(null);
  const chatRecognitionRef = useRef<any>(null);
  const [dialogueMode, setDialogueMode] = useState<"chat" | "studio">("chat");
  const [studioScript, setStudioScript] = useState("A: ¡Buenas! ¿Qué tal ha ido el día?\nB: Muy bien, gracias. He estado estudiando español.\nA: ¡Qué bien! ¿Quieres tomar un café?");
  const [studioTranslations, setStudioTranslations] = useState<string[]>([]);
  const [studioTranslationBusy, setStudioTranslationBusy] = useState(false);
  const [studioLineIndex, setStudioLineIndex] = useState(-1);
  const [studioPlaying, setStudioPlaying] = useState(false);
  const [studioVoices, setStudioVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [studioVoiceA, setStudioVoiceA] = useState("");
  const [studioVoiceB, setStudioVoiceB] = useState("");
  const [studioPaused, setStudioPaused] = useState(false);
  const [studioBusy, setStudioBusy] = useState(false);
  const [studioNotice, setStudioNotice] = useState("");
  const [studioRate, setStudioRate] = useState(0.92);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [matchingSelected, setMatchingSelected] = useState<string | null>(null);
  const [matchingDone, setMatchingDone] = useState<string[]>([]);
  const [extraGrammarLessons, setExtraGrammarLessons] = useState<{ id: string; title: string; subtitle: string; duration: string; rule: string; examples: { es: string; fa: string }[]; question: string; options: string[]; answer: string; explanation: string }[]>([]);
  const [grammarTopic, setGrammarTopic] = useState("");
  const [grammarNotes, setGrammarNotes] = useState("");
  const [grammarLevel, setGrammarLevel] = useState<"A1" | "A2" | "B1" | "B2">("A2");
  const [grammarGenerating, setGrammarGenerating] = useState(false);
  const [audioText, setAudioText] = useState("¡Hola! Estoy aprendiendo español de España.");
  const [audioTranscript, setAudioTranscript] = useState("");
  const [audioListening, setAudioListening] = useState(false);
  const [audioPaused, setAudioPaused] = useState(false);
  const [audioLanguage, setAudioLanguage] = useState<"es-ES" | "fa-IR">("es-ES");
  const [mascotMood, setMascotMood] = useState<"happy" | "thinking" | "celebrate">("happy");
  const studioRunId = useRef(0);
  const studioAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const studioAudioCacheRef = useRef(new globalThis.Map<string, { url: string; segments: any[] }>());
  const chatReplyAudioRef = useRef<HTMLAudioElement | null>(null);
  const [toast, setToast] = useState("");
  const [savingWord, setSavingWord] = useState(false);
  const [loadingWords, setLoadingWords] = useState(false);
  const [wordError, setWordError] = useState("");
  const { authState } = useAuth();
  useEffect(() => {
    try { setSoundEnabled(localStorage.getItem("lingua-quest-sound") !== "off"); setExtraGrammarLessons(JSON.parse(localStorage.getItem("lingua-quest-lessons") || "[]")); const savedLanguage = localStorage.getItem("lingua-quest-language"); if (savedLanguage === "fa" || savedLanguage === "en" || savedLanguage === "es") setUiLanguage(savedLanguage); } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem("lingua-quest-language", uiLanguage); } catch {} }, [uiLanguage]);
  useEffect(() => { try { localStorage.setItem("lingua-quest-lessons", JSON.stringify(extraGrammarLessons)); } catch {} }, [extraGrammarLessons]);
  useEffect(() => {
    try { localStorage.setItem("lingua-quest-sound", soundEnabled ? "on" : "off"); } catch {}
  }, [soundEnabled]);
  const studioLines = useMemo(() => studioScript.split(/\n+/).map((raw, index) => {
    const match = raw.match(/^\s*([AB])\s*[:：-]\s*(.+)$/i);
    return { speaker: (match?.[1]?.toUpperCase() || (index % 2 === 0 ? "A" : "B")) as "A" | "B", text: (match?.[2] || raw).trim() };
  }).filter(line => line.text.length > 0), [studioScript]);
  const chatHistoryQuery = useQuery({
    queryKey: ["lingua-quest-chat-history", chatConversationId],
    queryFn: () => getChatHistory({ conversationId: chatConversationId as number }),
    enabled: active === "dialogue" && authState.type === "authenticated" && chatConversationId !== null,
    refetchInterval: chatStatus === "processing" ? 2500 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (authState.type !== "authenticated") return;
    let cancelled = false;
    setLoadingWords(true);
    getVocabulary().then(result => {
      if (!cancelled) setWords(result.words.length ? includeStarterSlang(result.words.map(w => ({ ...w, id: String(w.id), example: w.example || "" }))) : starterWords);
    }).catch(error => {
      if (!cancelled) setWordError(error instanceof Error ? error.message : "بارگذاری واژه‌ها ناموفق بود.");
    }).finally(() => { if (!cancelled) setLoadingWords(false); });
    return () => { cancelled = true; };
  }, [authState.type]);

  useEffect(() => {
    if (active !== "dialogue" || authState.type !== "authenticated") return;
    let cancelled = false;
    setChatLoading(true); setChatError("");
    getChatConversations().then(items => {
      if (!cancelled && items.length) setChatConversationId(current => current ?? items[0].id);
    }).catch(error => {
      if (!cancelled) setChatError(error instanceof Error ? error.message : "گفت‌وگوها بارگذاری نشدند.");
    }).finally(() => { if (!cancelled) setChatLoading(false); });
    return () => { cancelled = true; };
  }, [active, authState.type]);

  useEffect(() => {
    if (!chatHistoryQuery.data) return;
    setChatMessages(chatHistoryQuery.data.messages);
    setChatStatus(chatHistoryQuery.data.status);
  }, [chatHistoryQuery.data]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setStudioNotice("مرورگر یا WebView این دستگاه از پخش گفتار پشتیبانی نمی‌کند.");
      return;
    }
    const loadVoices = () => {
      const available = getPreferredSpanishVoices(window.speechSynthesis.getVoices());
      setStudioVoices(available);
      setStudioVoiceA(current => current || available[0]?.voiceURI || "");
      setStudioVoiceB(current => current || available[1]?.voiceURI || available[0]?.voiceURI || "");
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      studioRunId.current += 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  useEffect(() => () => {
    try { chatRecognitionRef.current?.stop?.(); } catch {}
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    studioAudioRef.current?.pause();
    chatReplyAudioRef.current?.pause();
    studioAudioCacheRef.current.forEach(item => { if (item.url.startsWith("blob:")) URL.revokeObjectURL(item.url); });
  }, []);

  const filteredWords = useMemo(() => words.filter(w => (wordCategory === "all" || w.tag.toLowerCase().includes("slang")) && `${w.spanish} ${w.persian}`.toLowerCase().includes(search.toLowerCase())), [words, search, wordCategory]);
  const currentWord = words[gameIndex % Math.max(words.length, 1)];
  const gameChoices = useMemo(() => {
    if (!currentWord) return [];
    const others = words.filter(w => w.id !== currentWord.id).map(w => w.persian).slice(0, 3);
    return [currentWord.persian, ...others].sort((a, b) => a.localeCompare(b));
  }, [currentWord?.id, words]);

  const checkGameAnswer = (answer: string) => {
    if (!currentWord || gameFeedback) return;
    const expected = gameMode === "cloze" ? currentWord.spanish : currentWord.persian;
    const correct = answer.trim().toLocaleLowerCase() === expected.trim().toLocaleLowerCase();
    setGameAnswer(answer);
    setGameFeedback(correct ? "درست گفتی! عالیه ✨" : `پاسخ درست: ${expected}`);
    setMascotMood(correct ? "celebrate" : "thinking");
    playFeedbackSound(correct);
    if (correct) setGameScore(score => score + 1);
    if (authState.type === "authenticated" && typeof currentWord.id === "string") {
      postVocabulary({ action: "review", id: currentWord.id, rating: correct ? "good" : "again" }).catch(error => setWordError(error instanceof Error ? error.message : "ثبت مرور انجام نشد."));
    }
  };

  const speakSpanish = async (text: string) => {
    if (!soundEnabled) { setToast("صدای برنامه خاموش است؛ از دکمهٔ صدا در نوار بالا روشنش کن."); return; }
    if (typeof window === "undefined") { setToast("پخش صدا در این دستگاه پشتیبانی نمی‌شود."); return; }
    setToast("در حال آماده‌سازی صدای اسپانیایی دستگاه...");
    setAudioPaused(false);
    void stopLocalSpanish();
    ttsAudioRef.current?.pause();
    try {
      await speakLocalSpanish(text, studioRate, "female");
      setToast("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "موتور گفتار محلی در دسترس نیست.";
      setToast(`${message} در تنظیمات دستگاه یک صدای اسپانیایی (es-ES) فعال کن.`);
      window.setTimeout(() => setToast(""), 4200);
    }
  };

  const playPresetAudio = async (src: string) => {
    if (!soundEnabled) { setToast("صدای برنامه خاموش است."); return; }
    try {
      window.speechSynthesis?.cancel();
      ttsAudioRef.current?.pause();
      const audio = new Audio(src);
      audio.playbackRate = studioRate;
      ttsAudioRef.current = audio;
      audio.onended = () => { if (ttsAudioRef.current === audio) ttsAudioRef.current = null; };
      await audio.play();
    } catch { setToast("فایل صوتی آماده پخش نشد؛ دوباره امتحان کن."); }
  };

  const playFeedbackSound = (correct: boolean) => {
    if (!soundEnabled || typeof window === "undefined") return;
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = correct ? [523.25, 659.25, 783.99] : [392, 329.63];
      notes.forEach((frequency, index) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + index * (correct ? 0.105 : 0.14);
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(correct ? 0.055 : 0.035, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + (correct ? 0.16 : 0.19));
        oscillator.connect(gain); gain.connect(ctx.destination);
        oscillator.start(start); oscillator.stop(start + (correct ? 0.17 : 0.2));
      });
      window.setTimeout(() => void ctx.close(), 750);
    } catch {}
  };

  const nextGameQuestion = () => {
    setGameIndex(index => index + 1); setGameAnswer(""); setGameFeedback(""); setGameRevealed(false); setMatchingSelected(null); setMatchingDone([]);
  };

  const matchWord = (side: "es" | "fa", id: string) => {
    if (matchingDone.includes(id)) return;
    if (side === "es") { setMatchingSelected(id); return; }
    if (!matchingSelected) { setGameFeedback("اول یک واژهٔ اسپانیایی انتخاب کن."); return; }
    if (matchingSelected === id) {
      const next = [...matchingDone, id]; setMatchingDone(next); setMatchingSelected(null);
      playFeedbackSound(true);
      if (next.length >= Math.min(4, words.length)) { setGameFeedback("همهٔ جفت‌ها درست پیدا شدند! عالی بود ✨"); setGameScore(score => score + next.length); setMascotMood("celebrate"); }
    } else {
      setMatchingSelected(null); setGameFeedback("این دو با هم جور نیستند؛ دوباره امتحان کن.");
      playFeedbackSound(false);
      window.setTimeout(() => setGameFeedback(""), 1000);
    }
  };

  const generateGrammarLesson = async () => {
    if (!grammarTopic.trim() || grammarGenerating) return;
    if (authState.type !== "authenticated") { setToast("برای ساخت و ذخیرهٔ درس، ابتدا وارد حساب شو."); return; }
    setGrammarGenerating(true);
    try {
      const response = await fetch("/_api/grammar/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: grammarTopic.trim(), notes: grammarNotes.trim(), level: grammarLevel }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ساخت درس ناموفق بود.");
      setExtraGrammarLessons(current => [data, ...current]); setSelectedGrammar(data.id); setGrammarAnswer(""); setGrammarChecked(false); setGrammarTopic(""); setGrammarNotes("");
    } catch (error) { setToast(error instanceof Error ? error.message : "ساخت درس ناموفق بود."); window.setTimeout(() => setToast(""), 3200); }
    finally { setGrammarGenerating(false); }
  };

  const startAudioTranscription = () => {
    const Api = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Api) { setToast("تشخیص گفتار در این مرورگر در دسترس نیست."); return; }
    try {
      const recognition = new Api(); recognition.lang = audioLanguage; recognition.interimResults = true; recognition.continuous = false;
      recognition.onresult = (event: any) => setAudioTranscript(Array.from(event.results).map((r: any) => r[0]?.transcript || "").join(" "));
      recognition.onerror = () => setToast("دسترسی میکروفون یا تشخیص گفتار ناموفق بود.");
      recognition.onend = () => setAudioListening(false); setAudioListening(true); recognition.start();
    } catch { setAudioListening(false); setToast("میکروفون در دسترس نیست."); }
  };

  const addWord = async () => {
    if (!newSpanish.trim() || !newPersian.trim()) return;
    if (authState.type !== "authenticated") { setWordError("برای ذخیرهٔ دائمی واژه‌ها ابتدا وارد حساب شو."); return; }
    setSavingWord(true); setWordError("");
    try {
      await postVocabulary({ action: "add", spanish: newSpanish.trim(), persian: newPersian.trim(), english: newEnglish.trim() || undefined, example: newExample.trim() || undefined });
      const result = await getVocabulary();
      setWords(includeStarterSlang(result.words.map(w => ({ ...w, id: String(w.id), example: w.example || "" }))));
      setNewSpanish(""); setNewPersian(""); setNewEnglish(""); setNewExample(""); setShowAdd(false); setToast("واژه با موفقیت در حساب تو ذخیره شد!");
      window.setTimeout(() => setToast(""), 2600);
    } catch (error) { setWordError(error instanceof Error ? error.message : "ذخیره واژه انجام نشد."); }
    finally { setSavingWord(false); }
  };

  const removeWord = async (id: number | string) => {
    if (authState.type !== "authenticated" || typeof id === "number") return;
    try {
      await postVocabulary({ action: "delete", id: String(id) });
      const result = await getVocabulary();
      setWords(includeStarterSlang(result.words.map(w => ({ ...w, id: String(w.id), example: w.example || "" }))));
      setToast("واژه از گنجینه حذف شد."); window.setTimeout(() => setToast(""), 2200);
    } catch (error) { setWordError(error instanceof Error ? error.message : "حذف واژه انجام نشد."); }
  };

  const sendChatMessage = async () => {
    const text = chatInput.trim();
    if (!text || chatSending || authState.type !== "authenticated") return;
    setChatInput(""); setChatSending(true); setChatError("");
    try {
      const result = await postChatSend({ text, ...(chatConversationId ? { conversationId: chatConversationId } : { newConversation: true }) });
      if (result.conversationId !== chatConversationId) setChatMessages([]);
      setChatConversationId(result.conversationId);
      setChatStatus("processing");
    } catch (error) {
      setChatInput(text);
      setChatError(error instanceof Error ? error.message : "ارسال پیام ناموفق بود.");
    } finally { setChatSending(false); }
  };

  const translateToPersian = async (texts: string[]) => {
    if (authState.type !== "authenticated") throw new Error("برای ترجمهٔ مکالمه ابتدا وارد حساب کاربری شو.");
    const response = await fetch("/_api/language/translate", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts, target: "fa" }),
    });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.translations)) throw new Error(data.error || "ترجمه در دسترس نیست.");
    return data.translations as string[];
  };

  const translateChatMessage = async (id: string | number, text: string) => {
    const key = String(id);
    if (chatTranslationBusy) return;
    setChatTranslationBusy(key);
    try {
      const [translation] = await translateToPersian([text]);
      setChatTranslations(current => ({ ...current, [key]: translation }));
    } catch (error) {
      setChatError(error instanceof Error ? error.message : "ترجمه انجام نشد.");
    } finally { setChatTranslationBusy(null); }
  };

  const translateStudioScript = async () => {
    if (studioTranslationBusy || !studioLines.length) return;
    setStudioTranslationBusy(true);
    try {
      setStudioTranslations(await translateToPersian(studioLines.map(line => line.text)));
    } catch (error) {
      setStudioNotice(error instanceof Error ? error.message : "ترجمهٔ مکالمه انجام نشد.");
    } finally { setStudioTranslationBusy(false); }
  };

  const stopStudio = () => {
    studioRunId.current += 1;
    void stopLocalSpanish();
    studioAudioRef.current?.pause();
    studioAudioRef.current = null;
    setStudioPlaying(false); setStudioPaused(false); setStudioBusy(false); setStudioLineIndex(-1);
  };

  const playStudioWithDeviceVoices = (startIndex = 0) => {
    if (!soundEnabled) { setStudioNotice("صدای برنامه خاموش است؛ از نوار بالای صفحه روشنش کن."); return; }
    if (typeof window === "undefined") { setStudioNotice("پخش گفتار در این دستگاه در دسترس نیست."); return; }
    if (!studioLines.length) { setStudioNotice("ابتدا متن مکالمه را وارد کن."); return; }
    stopStudio();
    const runId = studioRunId.current;
    const speakNext = async (index: number) => {
      if (studioRunId.current !== runId) return;
      if (index >= studioLines.length) { setStudioPlaying(false); setStudioLineIndex(-1); return; }
      const line = studioLines[index];
      setStudioLineIndex(index);
      try {
        await speakLocalSpanish(line.text, studioRate, line.speaker === "A" ? "male" : "female", line.speaker === "A" ? studioVoiceA : studioVoiceB);
      } catch {
        if (studioRunId.current === runId) { setStudioPlaying(false); setStudioNotice("ساخت صدای عصبی ناموفق بود؛ اتصال اینترنت یا حافظهٔ آزاد دستگاه را بررسی کن و دوباره تلاش کن."); }
        return;
      }
      if (studioRunId.current === runId) void speakNext(index + 1);
    };
    setStudioNotice("صدای نصب‌شده روی دستگاه · گوینده A مرد و B زن. برای لهجهٔ اسپانیای اسپانیا صدای es-ES را انتخاب کن.");
    setStudioPlaying(true); setStudioPaused(false);
    void speakNext(Math.max(0, Math.min(startIndex, studioLines.length - 1)));
  };

  const playStudio = () => {
    if (!soundEnabled) { setStudioNotice("صدای برنامه خاموش است؛ از نوار بالا روشنش کن."); return; }
    if (!studioLines.length || studioBusy) return;
    playStudioWithDeviceVoices(0);
  };

  const startVoiceInput = () => {
    if (typeof window === "undefined") return;
    const SpeechRecognitionApi = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionApi) { setChatError("تشخیص گفتار در این WebView در دسترس نیست. می‌توانی متن را تایپ کنی."); return; }
    try {
      chatRecognitionRef.current?.stop?.();
      const recognition = new SpeechRecognitionApi();
      chatRecognitionRef.current = recognition;
      recognition.lang = chatSpeechLanguage;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript) setChatInput(previous => previous ? `${previous} ${transcript}` : transcript);
      };
      recognition.onerror = () => setChatError("صدای تو تشخیص داده نشد؛ دوباره امتحان کن یا متن را بنویس.");
      recognition.onend = () => { setChatListening(false); chatRecognitionRef.current = null; };
      setChatError(""); setChatListening(true); recognition.start();