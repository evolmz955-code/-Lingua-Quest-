import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BookOpen, Brain, Check, ChevronLeft, ChevronRight, Compass, Flame, Gamepad2, Headphones, Languages, Leaf, Map, MessageCircle, Mic, Plus, Search, Settings, Sparkles, Square, Star, Target, Trophy, Volume2, X, WandSparkles } from "lucide-react";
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
import InteractiveSpanishText from "../components/InteractiveSpanishText";
import mascotStyles from "../components/MascotCompanions.module.css";
import layoutStyles from "../components/NavigationOverrides.module.css";
import { speakLocalSpanish, stopLocalSpanish, pauseLocalSpanish, resumeLocalSpanish, prepareNaturalSpanishVoice, isNaturalSpanishVoiceEnabled, isNaturalSpanishVoiceReady, disableNaturalSpanishVoice, isCloudSpanishVoiceEnabled, setCloudSpanishVoiceEnabled } from "../helpers/localSpeech";
import { createClozePrompt } from "../helpers/cloze";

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
  { id: 12, spanish: "el finde", persian: "آخر هفته (خودمانی)", example: "Este finde voy a descansar.", tag: "Slang · اسپانیا" },
  { id: 13, spanish: "el curro", persian: "کار / محل کار (خودمانی)", example: "Tengo mucho curro esta semana.", tag: "Slang · اسپانیا" },
  { id: 14, spanish: "¡Qué fuerte!", persian: "عجب! / باورم نمی‌شود!", example: "¡Qué fuerte! No sabía que vivías aquí.", tag: "Slang · اسپانیا" },
  { id: 15, spanish: "me da palo", persian: "حوصله‌اش را ندارم / برایم سخت و ناخوشایند است", example: "Me da palo salir con este frío.", tag: "Slang · اسپانیا" },
  { id: 16, spanish: "estar a tope", persian: "سرحال یا بسیار مشغول بودن", example: "Hoy estoy a tope de trabajo.", tag: "Slang · اسپانیا" },
  { id: 17, spanish: "estar de bajón", persian: "بی‌حوصله و گرفته بودن", example: "Últimamente estoy un poco de bajón.", tag: "Slang · اسپانیا" },
  { id: 18, spanish: "una pasada", persian: "فوق‌العاده / محشر", example: "La exposición fue una pasada.", tag: "Slang · اسپانیا" },
  { id: 19, spanish: "¡Venga!", persian: "بجنب! / باشه، بریم! (بسته به بافت)", example: "¡Venga, que llegamos tarde!", tag: "Slang · اسپانیا" },
  { id: 20, spanish: "quedar", persian: "قرار گذاشتن و همدیگر را دیدن", example: "¿Quedamos para tomar un café?", tag: "Slang · اسپانیا" },
];

const includeStarterSlang = (saved: Word[]) => [...saved, ...starterWords.filter(word => word.tag.includes("Slang") && !saved.some(item => item.spanish === word.spanish))];
const LOCAL_VOCABULARY_KEY = "lingua-quest-vocabulary";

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
  const [newWordTag, setNewWordTag] = useState<"واژه‌های من" | "Slang · اسپانیا">("واژه‌های من");
  const [search, setSearch] = useState("");
  const [vocabularyMode, setVocabularyMode] = useState<"words" | "slang" | "verbs">("words");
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
  const audioRecognitionRef = useRef<any>(null);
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
  const [audioVoice, setAudioVoice] = useState<"female" | "male">("female");
  const [mascotMood, setMascotMood] = useState<"happy" | "thinking" | "celebrate">("happy");
  const studioRunId = useRef(0);
  const studioAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const studioAudioCacheRef = useRef(new globalThis.Map<string, { url: string; segments: any[] }>());
  const chatReplyAudioRef = useRef<HTMLAudioElement | null>(null);
  const [toast, setToast] = useState("");
  const [naturalVoiceStatus, setNaturalVoiceStatus] = useState<"disabled" | "enabled" | "loading" | "ready" | "error">("disabled");
  const [naturalVoiceError, setNaturalVoiceError] = useState("");
  const [cloudVoiceAvailable, setCloudVoiceAvailable] = useState(false);
  const [cloudVoiceChecking, setCloudVoiceChecking] = useState(true);
  const [cloudVoiceEnabled, setCloudVoiceEnabled] = useState(false);
  const [savingWord, setSavingWord] = useState(false);
  const [loadingWords, setLoadingWords] = useState(false);
  const [wordError, setWordError] = useState("");
  const { authState } = useAuth();
  useEffect(() => { if (isNaturalSpanishVoiceEnabled()) setNaturalVoiceStatus("enabled"); }, []);
  useEffect(() => {
    let active = true;
    setCloudVoiceEnabled(isCloudSpanishVoiceEnabled());
    fetch("/_api/speech/status", { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "وضعیت صدای آنلاین دریافت نشد.");
        if (!active) return;
        const configured = data.configured === true;
        setCloudVoiceAvailable(configured);
        if (!configured && isCloudSpanishVoiceEnabled()) {
          setCloudSpanishVoiceEnabled(false);
          setCloudVoiceEnabled(false);
        }
      })
      .catch(() => {
        if (active) setCloudVoiceAvailable(false);
      })
      .finally(() => {
        if (active) setCloudVoiceChecking(false);
      });
    return () => { active = false; };
  }, []);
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
    if (authState.type === "loading") return;

    if (authState.type !== "authenticated") {
      try {
        const saved = JSON.parse(localStorage.getItem(LOCAL_VOCABULARY_KEY) || "[]");
        const localWords = Array.isArray(saved) ? saved.filter((word: any) =>
          word && typeof word.id === "string" && word.id.startsWith("local-")
          && typeof word.spanish === "string" && word.spanish.trim()
          && typeof word.persian === "string" && word.persian.trim()
        ) as Word[] : [];
        setWords(includeStarterSlang([...starterWords, ...localWords]));
      } catch {
        setWords(starterWords);
      }
      setLoadingWords(false);
      return;
    }

    let cancelled = false;
    const loadAndMigrateVocabulary = async () => {
      setLoadingWords(true);
      setWordError("");
      try {
        const saved = JSON.parse(localStorage.getItem(LOCAL_VOCABULARY_KEY) || "[]");
        const localWords: Word[] = Array.isArray(saved) ? saved.filter((word: any) =>
          word && typeof word.id === "string" && word.id.startsWith("local-")
          && typeof word.spanish === "string" && word.spanish.trim()
          && typeof word.persian === "string" && word.persian.trim()
        ) : [];

        let result = await getVocabulary();
        if (localWords.length) {
          const knownWords = new Set(result.words.map(word => word.spanish.trim().toLocaleLowerCase()));
          const pendingWords = localWords.filter(word => {
            const key = word.spanish.trim().toLocaleLowerCase();
            if (knownWords.has(key)) return false;
            knownWords.add(key);
            return true;
          });

          // The API accepts at most 30 words per batch. Keep the local copy
          // until every batch succeeds, so a failed transfer can be retried.
          for (let index = 0; index < pendingWords.length; index += 30) {
            const batch = pendingWords.slice(index, index + 30);
            await postVocabulary({
              action: "bulkAdd",
              words: batch.map(word => ({
                spanish: word.spanish.trim(),
                persian: word.persian.trim(),
                english: word.english || undefined,
                example: word.example || undefined,
                tag: word.tag || "واژه‌های من",
              })),
            });
          }

          // Existing account words are treated as already migrated; clear the
          // guest copy only after all required inserts have completed.
          localStorage.removeItem(LOCAL_VOCABULARY_KEY);
          result = await getVocabulary();
        }

        if (!cancelled) {
          setWords(result.words.length
            ? includeStarterSlang(result.words.map(w => ({ ...w, id: String(w.id), example: w.example || "" })))
            : starterWords);
          if (localWords.length) {
            setToast(localWords.length === 1
              ? "واژهٔ مهمان به حساب کاربری‌ات منتقل شد."
              : `${localWords.length} واژهٔ مهمان به حساب کاربری‌ات منتقل شدند.`);
            window.setTimeout(() => setToast(""), 3200);
          }
        }
      } catch (error) {
        if (!cancelled) {
          setWordError(error instanceof Error
            ? `انتقال یا بارگذاری واژه‌ها ناموفق بود؛ نسخهٔ محلی حذف نشده و می‌توانی دوباره تلاش کنی. ${error.message}`
            : "انتقال یا بارگذاری واژه‌ها ناموفق بود؛ نسخهٔ محلی حذف نشده است.");
        }
      } finally {
        if (!cancelled) setLoadingWords(false);
      }
    };

    void loadAndMigrateVocabulary();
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
    try { audioRecognitionRef.current?.stop?.(); } catch {}
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    studioAudioRef.current?.pause();
    chatReplyAudioRef.current?.pause();
    studioAudioCacheRef.current.forEach(item => { if (item.url.startsWith("blob:")) URL.revokeObjectURL(item.url); });
  }, []);

  const filteredWords = useMemo(() => words.filter(w => (vocabularyMode !== "slang" || w.tag.toLowerCase().includes("slang")) && `${w.spanish} ${w.persian}`.toLowerCase().includes(search.toLowerCase())), [words, search, vocabularyMode]);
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

  const activateNaturalSpanishVoice = async () => {
    setCloudVoiceEnabled(false);
    setCloudSpanishVoiceEnabled(false);
    setNaturalVoiceStatus("loading");
    setNaturalVoiceError("");
    setToast("در حال آماده‌سازی صدای طبیعی اسپانیایی؛ بارگیری اولیه حدود ۱۲۱ مگابایت است...");
    try {
      const selectedVoice = await prepareNaturalSpanishVoice();
      setNaturalVoiceStatus("ready");
      setToast(`صدای طبیعی ${selectedVoice} آماده است.`);
      window.setTimeout(() => setToast(""), 3800);
    } catch (error) {
      const message = error instanceof Error ? error.message : "آماده‌سازی صدای طبیعی ناموفق بود.";
      setNaturalVoiceStatus("error");
      setNaturalVoiceError(message);
      setToast(message);
    }
  };

  const playNaturalSpanishSample = async () => {
    if (!soundEnabled) {
      setToast("صدای برنامه خاموش است؛ ابتدا صدا را روشن کن.");
      return;
    }
    setNaturalVoiceStatus("loading");
    setNaturalVoiceError("");
    try {
      await prepareNaturalSpanishVoice();
      await speakLocalSpanish("Hola, ¿qué tal? Me llamo Lola. Gracias por venir. ¿Cenamos juntos mañana? En Zaragoza hace buen tiempo.", 0.88, "female");
      setNaturalVoiceStatus("ready");
      setToast("نمونهٔ صدای انتخاب‌شده پخش شد.");
      window.setTimeout(() => setToast(""), 3000);
    } catch (error) {
      const message = error instanceof Error ? error.message : "پخش نمونهٔ صدا ناموفق بود.";
      setNaturalVoiceStatus("error");
      setNaturalVoiceError(message);
      setToast(message);
    }
  };

  const turnOffNaturalSpanishVoice = () => {
    disableNaturalSpanishVoice();
    setCloudSpanishVoiceEnabled(false);
    setCloudVoiceEnabled(false);
    setNaturalVoiceStatus("disabled");
    setNaturalVoiceError("");
    setToast("صدای طبیعی غیرفعال شد؛ صدای انتخاب‌شدهٔ دستگاه استفاده می‌شود.");
    window.setTimeout(() => setToast(""), 3200);
  };

  const toggleCloudSpanishVoice = () => {
    if (!cloudVoiceAvailable || authState.type !== "authenticated") return;
    const enabled = !cloudVoiceEnabled;
    setCloudVoiceEnabled(enabled);
    setCloudSpanishVoiceEnabled(enabled);
    if (enabled) {
      disableNaturalSpanishVoice();
      setNaturalVoiceStatus("disabled");
      setToast("صدای آنلاین طبیعی برای هر دو گوینده فعال شد.");
    } else {
      setToast("صدای آنلاین خاموش شد؛ از صدای محلی انتخاب‌شده استفاده می‌شود.");
    }
    window.setTimeout(() => setToast(""), 3200);
  };

  const speakSpanish = async (text: string) => {
    if (!soundEnabled) { setToast("صدای برنامه خاموش است؛ از دکمهٔ صدا در نوار بالا روشنش کن."); return; }
    if (typeof window === "undefined") { setToast("پخش صدا در این دستگاه پشتیبانی نمی‌شود."); return; }
    setToast("در حال آماده‌سازی صدای اسپانیایی...");
    setAudioPaused(false);
    void stopLocalSpanish();
    ttsAudioRef.current?.pause();
    try {
      await speakLocalSpanish(text, studioRate, "female");
      if (isNaturalSpanishVoiceReady()) setNaturalVoiceStatus("ready");
      setToast("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "موتور گفتار محلی در دسترس نیست.";
      setToast(`${message} تنظیمات صدای انتخاب‌شده را بررسی کن.`);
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
    if (!Api) { setToast("تشخیص گفتار در این مرورگر در دسترس نیست. از Safari یا Chrome سازگار و اجازهٔ میکروفون استفاده کن."); return; }
    try {
      const recognition = new Api();
      audioRecognitionRef.current = recognition;
      recognition.lang = audioLanguage;
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results).map((result: any) => result[0]?.transcript || "").join(" ");
        setAudioTranscript(transcript);
      };
      recognition.onerror = () => {
        setAudioListening(false);
        setToast("دسترسی میکروفون یا تشخیص گفتار ناموفق بود.");
      };
      recognition.onend = () => {
        setAudioListening(false);
        if (audioRecognitionRef.current === recognition) audioRecognitionRef.current = null;
      };
      setAudioListening(true);
      recognition.start();
    } catch {
      audioRecognitionRef.current = null;
      setAudioListening(false);
      setToast("میکروفون در دسترس نیست یا اجازهٔ آن داده نشده است.");
    }
  };

  const stopAudioTranscription = () => {
    try { audioRecognitionRef.current?.stop?.(); } catch {}
    audioRecognitionRef.current = null;
    setAudioListening(false);
  };

  useEffect(() => {
    if (active !== "audio" && audioRecognitionRef.current) {
      try { audioRecognitionRef.current.stop?.(); } catch {}
      audioRecognitionRef.current = null;
      setAudioListening(false);
    }
  }, [active]);

  const addWord = async () => {
    if (!newSpanish.trim() || !newPersian.trim()) return;
    setSavingWord(true); setWordError("");
    try {
      if (authState.type === "authenticated") {
        await postVocabulary({ action: "add", spanish: newSpanish.trim(), persian: newPersian.trim(), english: newEnglish.trim() || undefined, example: newExample.trim() || undefined, tag: newWordTag });
        const result = await getVocabulary();
        setWords(includeStarterSlang(result.words.map(w => ({ ...w, id: String(w.id), example: w.example || "" }))));
        setToast("واژه با موفقیت در حساب تو ذخیره شد!");
      } else {
        const localWord: Word = {
          id: `local-${Date.now()}`,
          spanish: newSpanish.trim(),
          persian: newPersian.trim(),
          english: newEnglish.trim() || undefined,
          example: newExample.trim(),
          tag: newWordTag,
        };
        const nextWords = [...words, localWord];
        setWords(nextWords);
        const localWords = nextWords.filter(word => typeof word.id === "string" && word.id.startsWith("local-"));
        localStorage.setItem(LOCAL_VOCABULARY_KEY, JSON.stringify(localWords));
        setToast("واژه روی همین دستگاه ذخیره شد؛ فعلاً بین دستگاه‌ها همگام نمی‌شود.");
      }
      setNewSpanish(""); setNewPersian(""); setNewEnglish(""); setNewExample(""); setNewWordTag("واژه‌های من"); setShowAdd(false);
      window.setTimeout(() => setToast(""), 3200);
    } catch (error) { setWordError(error instanceof Error ? error.message : "ذخیره واژه انجام نشد."); }
    finally { setSavingWord(false); }
  };

  const removeWord = async (id: number | string) => {
    if (typeof id === "number") return;
    try {
      if (authState.type === "authenticated") {
        await postVocabulary({ action: "delete", id: String(id) });
        const result = await getVocabulary();
        setWords(includeStarterSlang(result.words.map(w => ({ ...w, id: String(w.id), example: w.example || "" }))));
      } else {
        const nextWords = words.filter(word => word.id !== id);
        setWords(nextWords);
        localStorage.setItem(
          LOCAL_VOCABULARY_KEY,
          JSON.stringify(nextWords.filter(word => typeof word.id === "string" && word.id.startsWith("local-")))
        );
      }
      setToast("واژه از گنجینه حذف شد."); window.setTimeout(() => setToast(""), 2200);
    } catch (error) { setWordError(error instanceof Error ? error.message : "حذف واژه انجام نشد."); }
  };

  const sendChatMessage = async () => {
    const text = chatInput.trim();
    if (!text || chatSending || authState.type !== "authenticated") return;
    setChatInput(""); setChatSending(true); setChatError(""); setChatStatus("processing");
    try {
      const result = await postChatSend({ text, ...(chatConversationId ? { conversationId: chatConversationId } : { newConversation: true }) });
      if (result.conversationId !== chatConversationId) {
        setChatMessages([]);
        setChatTranslations({});
      }
      setChatConversationId(result.conversationId);
      if (result.status === "error") {
        try {
          const history = await getChatHistory({ conversationId: result.conversationId });
          setChatMessages(history.messages);
        } catch {
          // Keep the user message visible through the explicit error state.
        }
        setChatStatus("error");
        setChatError(result.error || "پاسخ‌گویی هوش مصنوعی ناموفق بود.");
      } else {
        const history = await getChatHistory({ conversationId: result.conversationId });
        setChatMessages(history.messages);
        setChatStatus(history.status);
      }
    } catch (error) {
      setChatInput(text);
      setChatStatus("error");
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
        if (studioRunId.current === runId) { setStudioPlaying(false); setStudioNotice("پخش صدای انتخاب‌شده ناموفق بود؛ اتصال اینترنت، تنظیمات صدا و حافظهٔ آزاد دستگاه را بررسی کن."); }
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
    } catch { setChatListening(false); setChatError("میکروفون در دسترس نیست یا اجازهٔ استفاده داده نشده است."); }
  };

  const speakChatReply = async (text: string) => {
    if (!soundEnabled) { setChatError("صدای برنامه خاموش است."); return; }
    if (typeof window === "undefined") { setChatError("پخش صدا در این دستگاه در دسترس نیست."); return; }
    const spanishText = text.split(/اصلاح جمله|\*\*اصلاح جمله\*\*|Correction/i)[0].replace(/[*#`]/g, "").trim();
    if (!spanishText) return;
    void stopLocalSpanish();
    chatReplyAudioRef.current?.pause();
    try {
      await speakLocalSpanish(spanishText, 0.88, "female");
      setChatError("");
    } catch {
      setChatError("پخش گفتار ناموفق بود؛ صدای اسپانیایی es-ES را در تنظیمات دستگاه فعال کن.");
    }
  };

  const saveWordFromText = async (spanish: string, persian: string, example: string) => {
    const cleanSpanish = spanish.trim();
    const cleanPersian = persian.trim();
    if (!cleanSpanish || !cleanPersian) throw new Error("واژه و معنی آن باید خالی نباشند.");
    const key = cleanSpanish.toLocaleLowerCase();
    const alreadySaved = words.some(word => word.spanish.trim().toLocaleLowerCase() === key);
    if (alreadySaved) throw new Error("این واژه از قبل در گنجینه‌ات وجود دارد.");

    if (authState.type === "authenticated") {
      await postVocabulary({ action: "add", spanish: cleanSpanish, persian: cleanPersian, example: example.slice(0, 500), tag: "واژه‌های متن" });
      const result = await getVocabulary();
      setWords(includeStarterSlang(result.words.map(word => ({ ...word, id: String(word.id), example: word.example || "" }))));
    } else {
      const localWord: Word = {
        id: `local-${Date.now()}`,
        spanish: cleanSpanish,
        persian: cleanPersian,
        example: example.slice(0, 500),
        tag: "واژه‌های متن",
      };
      const nextWords = [...words, localWord];
      setWords(nextWords);
      localStorage.setItem(LOCAL_VOCABULARY_KEY, JSON.stringify(nextWords.filter(word => typeof word.id === "string" && word.id.startsWith("local-"))));
    }

    setToast("واژه به گنجینه اضافه شد.");
    window.setTimeout(() => setToast(""), 2600);
  };

  const goTo = (id: string) => { setActive(id); setShowAdd(false); };

  return (
    <div className={styles.app} dir="rtl">
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <div className={styles.brandMark}><Map size={21} /></div>
          <div><strong>Lingua Quest</strong><span>سفرِ کشف زبان</span></div>
        </div>
        <div className={styles.sideLabel}>ماجراجویی تو</div>
        <nav className={styles.nav}>
          {navItems.map(item => {
            const Icon = item.icon;
            return <button key={item.id} className={`${styles.navItem} ${active === item.id ? styles.navActive : ""}`} onClick={() => goTo(item.id)}><Icon size={18} /><span>{navigationLabels[uiLanguage][item.id] || item.label}</span>{active === item.id && <span className={styles.navDot} />}</button>;
          })}
        </nav>
        <div className={styles.sideQuest}>
          <div className={styles.sideQuestIcon}><Sparkles size={17} /></div>
          <strong>هر روز یک قدم</strong>
          <p>حتی ده دقیقه تمرین، تو را جلو می‌برد.</p>
          <div className={styles.sideProgress}><span /></div>
          <small>۲ از ۳ مأموریت امروز</small>
        </div>
        <div className={styles.profileMini}><div className={styles.avatarMini}>Z</div><div><strong>ماجراجوی زبان</strong><span>سطح A2 · در مسیر B2</span></div><ChevronLeft size={16} /></div>
      </aside>

      <main className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumb}><span>دنیای اسپانیایی</span><ChevronLeft size={14} /><strong>{navigationLabels[uiLanguage][active] || navItems.find(n => n.id === active)?.label || "خانه"}</strong></div>
          <div className={styles.topActions}><div className={styles.streak}><Flame size={17} /><strong>۵</strong><span>روز پیاپی</span></div><button className={styles.iconButton} onClick={() => setSoundEnabled(value => !value)} aria-label={soundEnabled ? "خاموش کردن صدای برنامه" : "روشن کردن صدای برنامه"} title={soundEnabled ? "صدای برنامه روشن" : "صدای برنامه خاموش"}><Volume2 size={17} /></button><button className={styles.iconButton} aria-label="تنظیمات" title="تنظیمات" onClick={() => goTo("settings")}><Settings size={17}/></button><button className={styles.iconButton} aria-label="جست‌وجو" onClick={() => goTo("words")}><Search size={18} /></button><Link to="/login" className={styles.avatarTop} aria-label={authState.type === "authenticated" ? "حساب کاربری" : "ورود به حساب کاربری"}>{authState.type === "authenticated" ? authState.user.displayName.slice(0,1).toUpperCase() : "Z"}</Link></div>
        </header>

        {active === "home" && <>
          <section className={styles.welcome}>
            <div className={styles.welcomeCopy}>
              <div className={styles.eyebrow}><Sparkles size={14} /> فصل تازه‌ای از یادگیری</div>
              <h1>{uiLanguage === "en" ? "Hello, adventurer! Ready?" : uiLanguage === "es" ? "¡Hola, aventurera! ¿Lista?" : <>سلام، ماجراجو! <span>آماده‌ای؟</span></>}</h1>
              <p>هر واژه یک سرنخ است و هر مکالمه، دری به دنیایی تازه. بیا امروز کمی اسپانیایی کشف کنیم.</p>
              <div className={styles.welcomeActions}><Button onClick={() => goTo("games")}><Gamepad2 size={17} /> شروع تمرین امروز</Button><button className={styles.textButton} onClick={() => goTo("words")}>مرور واژه‌ها <ChevronLeft size={16} /></button></div>
            </div>
            <div className={mascotStyles.wrap}><img src="/_cdn/static/companion-fox-clean-transparent.png" alt="روباه راهنمای Lingua Quest" className={mascotStyles.fox}/><div className={mascotStyles.note}><Star size={13} fill="currentColor" /> {mascotMood === "celebrate" ? "¡Muy bien!" : mascotMood === "thinking" ? "¡Tú puedes!" : "¡Vamos!"}</div></div>
            <div className={styles.welcomeFoot}><span><Languages size={14} /> اسپانیاییِ اسپانیا</span><span>·</span><span>مسیر یادگیری A2 → B2</span></div>
          </section>

          <section className={styles.statsGrid}>
            <div className={styles.statCard}><div className={`${styles.statIcon} ${styles.coral}`}><Flame size={18} /></div><div><span>روزهای پیوسته</span><strong>۵ روز</strong><small>ادامه بده، عالیه!</small></div></div>
            <div className={styles.statCard}><div className={`${styles.statIcon} ${styles.lavender}`}><BookOpen size={18} /></div><div><span>واژه‌های آموخته</span><strong>{words.length + 42}</strong><small>۳ واژه تازه این هفته</small></div></div>
            <div className={styles.statCard}><div className={`${styles.statIcon} ${styles.gold}`}><Target size={18} /></div><div><span>پیشرفت هفتگی</span><strong>۶۸٪</strong><small>هدف: ۷۰٪</small></div></div>
            <div className={styles.statCard}><div className={`${styles.statIcon} ${styles.lavender}`}><Trophy size={18} /></div><div><span>نشان‌های تو</span><strong>۸ نشان</strong><small>یک قدم تا نشان بعدی</small></div></div>
          </section>

          <div className={styles.sectionHeading}><div><span className={styles.sectionKicker}>نقشه امروز</span><h2>مأموریت‌های تو</h2></div><button className={styles.textButton} onClick={() => goTo("games")}>همه تمرین‌ها <ChevronLeft size={16} /></button></div>
          <section className={styles.missions}>
            <button className={`${styles.missionCard} ${styles.missionDone}`} onClick={() => {setToast("آفرین! این مأموریت انجام شده است."); window.setTimeout(() => setToast(""), 2200);}}><div className={styles.missionIcon}><Check size={19} /></div><div className={styles.missionText}><span>۵ دقیقه · واژگان</span><strong>مرور ۱۰ واژه قدیمی</strong><small>انجام شد</small></div><span className={styles.donePill}>تکمیل شد</span></button>
            <button className={styles.missionCard} onClick={() => goTo("grammar")}><div className={`${styles.missionIcon} ${styles.missionGrammar}`}><Brain size={19} /></div><div className={styles.missionText}><span>۸ دقیقه · گرامر</span><strong>تمرین زمان گذشته</strong><small>۴ سؤال برای تسلط بیشتر</small></div><span className={styles.missionArrow}><ChevronLeft size={18} /></span></button>
            <button className={styles.missionCard} onClick={() => goTo("dialogue")}><div className={`${styles.missionIcon} ${styles.missionTalk}`}><MessageCircle size={19} /></div><div className={styles.missionText}><span>۵ دقیقه · مکالمه</span><strong>یک گفت‌وگوی کوتاه</strong><small>تمرین صحبت کردن</small></div><span className={styles.missionArrow}><ChevronLeft size={18} /></span></button>
          </section>
          <section className={styles.bottomGrid}>
            <div className={styles.wordPreview}><div className={styles.sectionHeading}><div><span className={styles.sectionKicker}>یک واژه برای امروز</span><h2>واژه‌ی جادویی</h2></div><div className={styles.wordSpark}><Sparkles size={17} /></div></div><div className={styles.wordBig}>desenvolverse</div><div className={styles.wordMeaning}>از پسِ کاری برآمدن · راحت عمل کردن</div><p className={styles.wordExample}>«Poco a poco, me desenvuelvo mejor en español.»</p><div className={styles.wordFooter}><span>فعل · سطح B1</span><button onClick={() => speakSpanish("desenvolverse")}><Volume2 size={16} /> شنیدن تلفظ</button></div></div>
            <div className={styles.progressCard}><div className={styles.sectionHeading}><div><span className={styles.sectionKicker}>مسیر یادگیری</span><h2>نقشه‌ی پیشرفت</h2></div><Compass size={20} className={styles.compassIcon} /></div><div className={styles.levelRow}><div><span>سطح فعلی</span><strong>A2 <small>پیش‌متوسط</small></strong></div><div className={styles.levelNext}>هدف بعدی <b>B1</b></div></div><div className={styles.levelTrack}><span /></div><div className={styles.levelMeta}><span>۶۸٪ تا سطح بعدی</span><span>۱۲ از ۱۸ درس</span></div><div className={styles.levelQuote}>«هر روز کمی بهتر از دیروز.»</div></div>
          </section>
        </>}

        {active === "words" && <section className={styles.contentPage}><div className={styles.pageIntro}><div><span className={styles.sectionKicker}>گنجینه شخصی تو</span><h1>{uiLanguage === "en" ? "Build your vocabulary" : uiLanguage === "es" ? "Amplía tu vocabulario" : "گنجینهٔ واژگان"}</h1><p>واژه‌ها، اسلنگ‌های اسپانیای اسپانیا و صرف فعل‌ها در یک جا.</p></div><Button onClick={() => {setWordError(""); setNewWordTag(vocabularyMode === "slang" ? "Slang · اسپانیا" : "واژه‌های من"); setShowAdd(true);}}><Plus size={17} /> افزودن واژه</Button></div>{authState.type !== "authenticated" && <div className={styles.comingNote}><BookOpen size={18}/><div><strong>واژه‌های خودت را برای همیشه نگه دار</strong><p>برای ذخیره و همگام‌سازی واژه‌ها بین دستگاه‌ها، <Link to="/login">وارد حساب شو یا حساب بساز</Link>. در حالت مهمان، واژه‌ها روی همین دستگاه ذخیره می‌شوند.</p></div></div>}{wordError && <div className={styles.emptyState}>{wordError}</div>}<div style={{marginBottom:12}}><Button variant="secondary" onClick={()=>playPresetAudio("/_cdn/static/lingua-quest-words.wav")}><Volume2 size={15}/> شنیدن بستهٔ واژه‌های پایه با صدای طبیعی</Button></div><div className={styles.vocabularyTabs} role="tablist" aria-label="بخش‌های گنجینهٔ واژگان"><button type="button" role="tab" aria-selected={vocabularyMode==="words"} className={vocabularyMode==="words"?styles.vocabularyTabActive:styles.vocabularyTab} onClick={()=>setVocabularyMode("words")}>همهٔ واژه‌ها</button><button type="button" role="tab" aria-selected={vocabularyMode==="slang"} className={vocabularyMode==="slang"?styles.vocabularyTabActive:styles.vocabularyTab} onClick={()=>setVocabularyMode("slang")}>🇪🇸 اسلنگ اسپانیا</button><button type="button" role="tab" aria-selected={vocabularyMode==="verbs"} className={vocabularyMode==="verbs"?styles.vocabularyTabActive:styles.vocabularyTab} onClick={()=>setVocabularyMode("verbs")}>صرف افعال</button></div>{vocabularyMode === "verbs" ? <VerbConjugator onSpeak={speakSpanish}/> : <><PdfLearningImporter mode="vocabulary" onImported={async data=>{if(authState.type!=="authenticated"){setWordError("برای واردکردن واژه از PDF ابتدا وارد حساب شو.");return;}await postVocabulary({action:"bulkAdd",words:data.words});const result=await getVocabulary();setWords(includeStarterSlang(result.words.map(w=>({...w,id:String(w.id),example:w.example||""}))));setToast(`${data.words.length} واژه از PDF اضافه شد.`);window.setTimeout(()=>setToast(""),2600);}}/><div className={styles.searchBox}><Search size={18} /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder={vocabularyMode==="slang"?"جست‌وجوی اصطلاحات خودمانی اسپانیا...":"جست‌وجوی واژه یا معنی..."}/></div>{loadingWords && <div className={styles.emptyState}>در حال بارگذاری گنجینه...</div>}<div className={styles.wordList}>{filteredWords.map(w => <article className={styles.wordRow} key={w.id}><div className={styles.wordInitial}>Aa</div><div className={styles.wordRowMain}><strong>{w.spanish}</strong><span>{w.persian}</span>{w.english && <small>{w.english}</small>}<small>{w.example}</small></div><span className={styles.wordTag}>{w.tag}</span><button className={styles.iconButton} onClick={() => speakSpanish(w.spanish)} aria-label="شنیدن تلفظ"><Volume2 size={17} /></button>{authState.type === "authenticated" && typeof w.id === "string" && <button className={styles.iconButton} onClick={() => removeWord(w.id)} aria-label="حذف واژه"><X size={15}/></button>}</article>)}{filteredWords.length === 0 && !loadingWords && <div className={styles.emptyState}>{vocabularyMode==="slang"?"هنوز اصطلاح اسلنگی در این بخش نیست.":"چیزی پیدا نشد. یک واژهٔ تازه اضافه کن!"}</div>}</div></>}</section>}

        {active === "games" && <section className={styles.contentPage}><div className={styles.pageIntro}><div><span className={styles.sectionKicker}>تمرین هوشمند</span><h1>{uiLanguage === "en" ? "Word games" : uiLanguage === "es" ? "Juegos de palabras" : "بازی با واژه‌ها"}</h1><p>چهار مدل تمرین با واژه‌های گنجینهٔ خودت.</p></div><div className={styles.pageCompanion}><img src="/_cdn/static/companion-dragon-transparent.png" alt="اژدهای کوچک، همراه بازی‌ها"/><div><span>اژدهای بازیگوش</span><div className={styles.gameCount}><Gamepad2 size={19}/><strong>{words.length}</strong><span>واژه در گنجینه</span></div></div></div></div><div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:14}}>{([{id:"quiz",label:"چهارگزینه‌ای"},{id:"matching",label:"جفت‌یابی"},{id:"typing",label:"نوشتن معنی"},{id:"cloze",label:"جای خالی"}] as const).map(mode => <button key={mode.id} onClick={() => {setGameMode(mode.id);setGameAnswer("");setGameFeedback("");}} style={{border:gameMode===mode.id?"1px solid #d98561":"1px solid var(--border)",background:gameMode===mode.id?"#f8e8de":"var(--card)",color:gameMode===mode.id?"#a65439":"var(--foreground)",padding:"9px 13px",borderRadius:12,fontSize:11,cursor:"pointer"}}>{mode.label}</button>)}</div><div className={styles.gamePanel}><div className={styles.gameTop}><span className={styles.gameLabel}><Sparkles size={14} /> چالش واژگان</span><span className={styles.gameProgress}>سؤال {gameIndex + 1} · امتیاز {gameScore}</span><button className={styles.wordTag} onClick={()=>setSoundEnabled(value=>!value)}>{soundEnabled?"🔊 صدا روشن":"🔇 صدا خاموش"}</button></div><div className={styles.gamePrompt}>{gameMode === "cloze" ? "کلمهٔ جاافتاده را کامل کن" : gameMode === "typing" ? "معنی فارسی این واژه را بنویس" : gameMode === "matching" ? "جفت درست این واژه را پیدا کن" : "معنی درست این واژه کدام است؟"}</div><button type="button" className={styles.textButton} style={{marginTop:10}} onClick={()=>currentWord && speakSpanish(currentWord.spanish)}><Volume2 size={16}/> شنیدن تلفظ</button><div className={styles.gameWord}><InteractiveSpanishText text={gameMode === "cloze" ? createClozePrompt(currentWord) : currentWord?.spanish || "¡Hola!"} canTranslate={authState.type === "authenticated"} onAddWord={saveWordFromText}/></div>{gameMode === "matching" ? <div className={styles.matchBoard}><div className={styles.matchColumn}><strong>Español</strong>{words.slice(gameIndex % Math.max(1, words.length), gameIndex % Math.max(1, words.length) + Math.min(4, words.length)).map(w => <button key={`es-${w.id}`} disabled={matchingDone.includes(String(w.id))} className={matchingSelected === String(w.id) ? styles.matchSelected : matchingDone.includes(String(w.id)) ? styles.matchDone : ""} onClick={() => matchWord("es", String(w.id))}>{w.spanish}<span aria-label="شنیدن تلفظ" onClick={e => {e.stopPropagation();speakSpanish(w.spanish);}}><Volume2 size={13}/></span></button>)}</div><div className={styles.matchColumn}><strong>فارسی</strong>{words.slice(gameIndex % Math.max(1, words.length), gameIndex % Math.max(1, words.length) + Math.min(4, words.length)).map(w => <button key={`fa-${w.id}`} disabled={matchingDone.includes(String(w.id))} className={matchingDone.includes(String(w.id)) ? styles.matchDone : ""} onClick={() => matchWord("fa", String(w.id))}>{w.persian}</button>)}</div></div> : gameMode === "typing" || gameMode === "cloze" ? <div style={{display:"flex",gap:8,marginTop:20}}><Input value={gameAnswer} onChange={e => setGameAnswer(e.target.value)} placeholder={gameMode === "cloze" ? "کلمه اسپانیایی..." : "معنی فارسی..."} disabled={!!gameFeedback} onKeyDown={e => e.key === "Enter" && checkGameAnswer(gameAnswer)} /><Button onClick={() => checkGameAnswer(gameAnswer)} disabled={!gameAnswer.trim() || !!gameFeedback}>بررسی</Button></div> : <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:9,marginTop:20}}>{gameChoices.map(choice => <button key={choice} disabled={!!gameFeedback} onClick={() => checkGameAnswer(choice)} style={{padding:13,borderRadius:12,border:"1px solid var(--border)",background:gameFeedback && choice===currentWord?.persian?"#eee5fb":"var(--surface)",color:"var(--foreground)",fontSize:12,cursor:"pointer"}}>{choice}</button>)}</div>}{gameFeedback && <div className={styles.answerReveal}><Check size={18}/><strong>{gameFeedback}</strong>{currentWord?.example && <span>{currentWord.example}</span>}</div>}<div className={styles.gameActions}><Button onClick={nextGameQuestion}>سؤال بعدی <ChevronLeft size={16}/></Button><Button variant="secondary" onClick={() => {setGameIndex(0);setGameScore(0);setGameAnswer("");setGameFeedback("");}}>شروع دوباره</Button></div></div><div className={styles.gameTip}><Star size={17} /><span>واژه‌هایی که در گنجینه ذخیره می‌کنی، به تمرین‌ها اضافه می‌شوند. در حالت جای خالی، جملهٔ نمونهٔ هر واژه استفاده می‌شود.</span></div></section>}

        {active === "grammar" && <section className={styles.contentPage}><div className={styles.pageIntro}><div><span className={styles.sectionKicker}>یادگیری مرحله‌به‌مرحله</span><h1>{uiLanguage === "en" ? "Grammar academy" : uiLanguage === "es" ? "Academia de gramática" : "آکادمی گرامر"}</h1><p>درس کوتاه، مثال طبیعی و تمرین با بازخورد فوری.</p></div><div className={styles.grammarIntroSide}><div className={styles.levelChip}>سطح A2</div></div></div><div style={{marginBottom:14}}><Button variant="secondary" onClick={()=>playPresetAudio("/_cdn/static/lingua-quest-grammar-examples.wav")}><Volume2 size={15}/> شنیدن بستهٔ مثال‌های گرامر</Button></div>{!selectedGrammar && <VerbConjugator onSpeak={speakSpanish}/ >}{!selectedGrammar ? <><div className={styles.grammarBuilder}><div><WandSparkles size={20}/><strong>درس‌ساز هوشمند</strong><span>موضوع یا متن گرامری را وارد کن تا درس اختصاصی بسازیم.</span></div><Input value={grammarTopic} onChange={e => setGrammarTopic(e.target.value)} placeholder="مثلاً: تفاوت aunque و sin embargo"/><textarea value={grammarNotes} onChange={e => setGrammarNotes(e.target.value)} placeholder="متن، نکته یا مثال دلخواه (اختیاری)" rows={3}/><div className={styles.builderFoot}><select value={grammarLevel} onChange={e => setGrammarLevel(e.target.value as any)}><option>A1</option><option>A2</option><option>B1</option><option>B2</option></select><Button onClick={generateGrammarLesson} disabled={grammarGenerating || grammarTopic.trim().length < 2}><WandSparkles size={16}/>{grammarGenerating ? "در حال ساخت درس..." : "ساخت درس"}</Button></div></div><PdfLearningImporter mode="grammar" level={grammarLevel} onImported={data=>{setExtraGrammarLessons(current=>[data.lesson,...current]);setSelectedGrammar(data.lesson.id);setToast("درس استخراج‌شده به آکادمی اضافه شد.");window.setTimeout(()=>setToast(""),2600);}}/><div className={styles.lessonGrid}>{[...extraGrammarLessons, ...moreGrammarLessons, ...grammarLessons].map((lesson, index) => <button key={lesson.id} className={styles.lessonCard} onClick={() => {setSelectedGrammar(lesson.id);setGrammarAnswer("");setGrammarChecked(false);}}><span className={styles.lessonNo}>{String(index + 1).padStart(2,"0")}</span><div className={styles.lessonIcon}>{index===0?<BookOpen size={20}/>:index===1?<Leaf size={20}/>:<Languages size={20}/>}</div><strong>{lesson.title}</strong><p>{lesson.subtitle}</p><span className={styles.lessonMeta}>{lesson.duration} · یک تمرین تعاملی</span>{completedGrammar.includes(lesson.id) && <span className={styles.donePill}>تکمیل شد</span>}</button>)}</div><div className={styles.comingNote}><Sparkles size={18}/><div><strong>مسیر گرامر اسپانیای اسپانیا</strong><p>از پایه تا B2 پیش برو؛ یا موضوع و متن دلخواهت را بده تا یک درس تازه با توضیح فارسی، مثال‌های اسپانیاییِ اسپانیا و آزمون ساخته شود.</p></div></div></> : (() => { const lesson = [...extraGrammarLessons, ...moreGrammarLessons, ...grammarLessons].find(item => item.id === selectedGrammar)!; const correct = grammarAnswer === lesson.answer; return <div className={grammarStyles.lesson}><button className={styles.textButton} onClick={() => setSelectedGrammar(null)}><ChevronRight size={16}/> بازگشت به درس‌ها</button><span className={styles.sectionKicker}>درس تعاملی · A2</span><h2>{lesson.title}</h2><p className={grammarStyles.rule}>{lesson.rule}</p><div className={grammarStyles.examples}>{lesson.examples.map((example,index)=><div key={index}><strong><InteractiveSpanishText text={example.es} canTranslate={authState.type === "authenticated"} onAddWord={saveWordFromText}/></strong><span>{example.fa}</span><button type="button" className={styles.textButton} onClick={() => speakSpanish(example.es)}><Volume2 size={15}/> شنیدن تلفظ</button></div>)}</div><div className={grammarStyles.quiz}><span className={styles.sectionKicker}>حالا تو امتحان کن</span><h3><InteractiveSpanishText text={lesson.question} canTranslate={authState.type === "authenticated"} onAddWord={saveWordFromText}/></h3><button type="button" className={styles.textButton} onClick={() => speakSpanish(lesson.question)}><Volume2 size={15}/> شنیدن سؤال</button><div className={grammarStyles.options}>{lesson.options.map(option=><button key={option} onClick={()=>{setGrammarAnswer(option);setGrammarChecked(false);}} className={grammarAnswer===option?grammarStyles.selected:""}>{option}</button>)}</div><div className={styles.gameActions}><Button onClick={()=>setGrammarChecked(true)} disabled={!grammarAnswer}>بررسی پاسخ</Button><Button variant="secondary" onClick={()=>{setGrammarAnswer("");setGrammarChecked(false);}}>پاک کردن</Button></div>{grammarChecked && <div className={styles.answerReveal}><strong>{correct?"درست است! آفرین ✨":"این بار نه؛ با هم مرور کنیم."}</strong><span>{lesson.explanation}</span>{correct && <Button onClick={()=>{setCompletedGrammar(prev=>prev.includes(lesson.id)?prev:[...prev,lesson.id]);setSelectedGrammar(null);}}>ثبت تکمیل درس</Button>}</div>}</div></div>; })()}</section>}

        {active === "dialogue" && <section className={styles.contentPage}><div className={styles.pageIntro}><div><span className={styles.sectionKicker}>تمرین صحبت کردن</span><h1>{uiLanguage === "en" ? "Conversation room" : uiLanguage === "es" ? "Sala de conversación" : "اتاق مکالمه"}</h1><p>با یک همراه اسپانیایی‌زبان از اسپانیا تمرین کن؛ اشتباهات مهمت را هم به فارسی توضیح می‌دهد.</p></div><div className={styles.levelChip}>Español de España</div></div><div className={chatStyles.modeTabs}><button className={dialogueMode==="chat"?chatStyles.modeActive:""} onClick={()=>setDialogueMode("chat")}><MessageCircle size={15}/> مکالمه با AI</button><button className={dialogueMode==="studio"?chatStyles.modeActive:""} onClick={()=>setDialogueMode("studio")}><Headphones size={15}/> استودیو دو صدا</button></div>{dialogueMode === "chat" ? <>{authState.type !== "authenticated" ? <div className={styles.comingNote}><MessageCircle size={18}/><div><strong>برای شروع مکالمه وارد حساب شو</strong><p>مکالمه‌ها به حساب خودت وصل می‌شوند و تاریخچه‌ات محفوظ می‌ماند. <Link to="/login">ورود یا ساخت حساب</Link></p></div></div> : <div className={chatStyles.chatShell}><div className={chatStyles.chatTop}><div className={chatStyles.chatAvatar}><MessageCircle size={20}/></div><div><strong>Tu amigo español</strong><span><i/> مکالمهٔ طبیعی · سطح A2–B2</span></div><Button variant="secondary" size="sm" onClick={()=>{setChatConversationId(null);setChatMessages([]);setChatStatus("idle");setChatError("");}}>گفت‌وگوی تازه</Button></div><div className={chatStyles.chatBody}>{chatLoading && !chatMessages.length && <div className={chatStyles.chatEmpty}>در حال آماده‌کردن اتاق مکالمه...</div>}{!chatMessages.length && !chatLoading && <div className={chatStyles.chatWelcome}><div className={chatStyles.welcomeStar}><Sparkles size={22}/></div><h3>¡Hola! ¿Cómo estás?</h3><p>می‌توانیم دربارهٔ روزت، هنر، فیلم، سفر یا هر موضوعی که دوست داری صحبت کنیم.</p><div className={chatStyles.suggestions}>{["¿Qué has hecho hoy?","Quiero practicar el pasado.","Hablemos de viajes."].map(prompt=><button key={prompt} onClick={()=>setChatInput(prompt)}>{prompt}</button>)}</div></div>}{chatMessages.map(message=><div key={message.id} className={`${chatStyles.message} ${message.sender==="user"?chatStyles.userMessage:chatStyles.assistantMessage}`}><div className={chatStyles.messageRole}>{message.sender==="user"?"تو":"همراه اسپانیایی"}</div><InteractiveSpanishText text={message.text} canTranslate={authState.type === "authenticated"} onAddWord={saveWordFromText}/><div style={{display:"flex",gap:10,flexWrap:"wrap"}}>{message.sender==="assistant" && <button type="button" className={chatStyles.messageSpeak} onClick={()=>speakChatReply(message.text)} aria-label="شنیدن پاسخ اسپانیایی"><Volume2 size={14}/> شنیدن پاسخ</button>}<button type="button" className={chatStyles.messageSpeak} disabled={chatTranslationBusy===String(message.id)} onClick={()=>translateChatMessage(message.id,message.text)}>{chatTranslationBusy===String(message.id)?"در حال ترجمه...":chatTranslations[String(message.id)]?"ترجمه آماده است":"ترجمه به فارسی"}</button></div>{chatTranslations[String(message.id)] && <p dir="rtl" style={{marginTop:8,padding:10,borderRadius:10,background:"#f4effa",color:"#654b7d",fontSize:12,lineHeight:1.9}}>{chatTranslations[String(message.id)]}</p>}{message.attachments.map((attachment,index)=><a key={index} href={attachment.url} target="_blank" rel="noreferrer">{attachment.type==="pdf"?"مشاهده PDF":"مشاهده تصویر"}</a>)}</div>)}{chatStatus==="processing" && <div className={`${chatStyles.message} ${chatStyles.assistantMessage}`}><div className={chatStyles.typing}><i/><i/><i/></div></div>}</div><SessionReview messages={chatMessages.map(message=>({sender:message.sender==="user"?"user":"assistant",text:message.text}))} disabled={chatStatus==="processing"}/>{chatError && <div className={chatStyles.error}>{chatError}</div>}{chatHistoryQuery.isError && <div className={chatStyles.error}>{chatHistoryQuery.error instanceof Error ? chatHistoryQuery.error.message : "تاریخچه مکالمه بارگذاری نشد."}</div>}{chatStatus==="error" && !chatError && <div className={chatStyles.error}>پاسخ‌گویی هوش مصنوعی انجام نشد. دوباره تلاش کن.</div>}<form className={chatStyles.composer} onSubmit={e=>{e.preventDefault();void sendChatMessage();}}><button type="button" className={chatStyles.voiceButton} onClick={()=>setChatSpeechLanguage(current=>current==="es-ES"?"fa-IR":"es-ES")} title="تغییر زبان تشخیص گفتار">{chatSpeechLanguage==="es-ES"?"ES":"FA"}</button><button type="button" className={chatStyles.voiceButton} onClick={()=>{if(chatListening){chatRecognitionRef.current?.stop?.();setChatListening(false);}else startVoiceInput();}} title="ورودی صوتی" disabled={chatSending}>{chatListening?<span className={chatStyles.listeningDot}/>:<Mic size={16}/>}</button><Input value={chatInput} onChange={e=>setChatInput(e.target.value)} placeholder="به اسپانیایی یا فارسی بنویس..." disabled={chatSending}/><Button type="submit" disabled={!chatInput.trim()||chatSending}><MessageCircle size={16}/> ارسال</Button></form><div className={chatStyles.chatFoot}>پاسخ‌ها از طریق Gemini ساخته می‌شوند؛ مدل قابل انتخاب در تنظیمات سرور است.</div></div>}</> : <div className={chatStyles.studioShell}><div className={chatStyles.studioIntro}><div><span className={styles.sectionKicker}>Dialogue Studio</span><h2>مکالمه‌ات را به دو صدا تبدیل کن</h2><p>هر خط را با A: یا B: شروع کن. متن هم‌زمان با خواندن، خط‌به‌خط روشن می‌شود.</p></div><span className={chatStyles.voiceBadge}><Volume2 size={15}/> {cloudVoiceEnabled ? "هر دو گوینده: Google Chirp 3 HD · es-ES" : "گوینده زن: صدای طبیعی Lola · گوینده مرد: صدای دستگاه"}</span></div><div className={chatStyles.voiceSelects}><label>گوینده A · مرد (در حالت جایگزین)<select value={studioVoiceA} onChange={event=>setStudioVoiceA(event.target.value)}><option value="">صدای پیش‌فرض دستگاه</option>{studioVoices.map(voice=><option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}</select></label><label>گوینده B · زن (در حالت جایگزین)<select value={studioVoiceB} onChange={event=>setStudioVoiceB(event.target.value)}><option value="">صدای پیش‌فرض دستگاه</option>{studioVoices.map(voice=><option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}</select></label></div><textarea className={chatStyles.studioTextarea} value={studioScript} onChange={e=>setStudioScript(e.target.value)} rows={7} placeholder={"A: ¡Hola! ¿Qué tal?\nB: Muy bien, gracias."}/><div className={chatStyles.studioControls}><label style={{display:"flex",alignItems:"center",gap:8,fontSize:11}}>سرعت <input type="range" min="0.65" max="1.15" step="0.05" value={studioRate} onChange={e=>setStudioRate(Number(e.target.value))}/><b>{studioRate.toFixed(2)}×</b></label>{studioPlaying || studioPaused ? <><Button onClick={() => { if (studioPaused) { resumeLocalSpanish(); setStudioPaused(false); setStudioPlaying(true); } else { pauseLocalSpanish(); setStudioPaused(true); setStudioPlaying(false); } }} variant="secondary">{studioPaused ? "ادامه" : "مکث"}</Button><Button onClick={stopStudio} variant="secondary">توقف</Button></> : <Button onClick={playStudio} disabled={studioBusy}><Volume2 size={16}/>{studioBusy ? "در حال آماده‌سازی..." : "پخش مکالمه"}</Button>}<span>{cloudVoiceEnabled ? "هر دو گوینده با صدای طبیعی آنلاین اسپانیای اسپانیا خوانده می‌شوند." : "A مرد: صدای es-ES دستگاه · B زن: صدای طبیعی انتخاب‌شده یا صدای جایگزین دستگاه"}</span></div>{authState.type !== "authenticated" && <div className={styles.comingNote}><MessageCircle size={18}/><div><strong>ترجمه به حساب کاربری نیاز دارد</strong><p>برای جلوگیری از مصرف بی‌اجازهٔ اعتبار AI، ترجمه فقط پس از ورود فعال است. <Link to="/login">وارد حساب شو یا حساب بساز</Link>.</p></div></div>}<div style={{display:"flex",justifyContent:"flex-start",marginTop:12}}><Button variant="secondary" onClick={translateStudioScript} disabled={studioTranslationBusy || authState.type !== "authenticated"}>{studioTranslationBusy?"در حال ترجمه...":"ترجمهٔ همهٔ خطوط به فارسی"}</Button></div><div className={chatStyles.scriptLines}>{studioLines.map((line,index)=><div key={index} className={`${chatStyles.scriptLine} ${studioLineIndex===index?chatStyles.currentLine:""}`}><b className={line.speaker==="A"?chatStyles.speakerA:chatStyles.speakerB}>{line.speaker}</b><span><InteractiveSpanishText text={line.text} canTranslate={authState.type === "authenticated"} onAddWord={saveWordFromText}/>{studioTranslations[index] && <small dir="rtl" style={{display:"block",marginTop:7,color:"#80638f"}}>{studioTranslations[index]}</small>}</span></div>)}</div>{studioNotice && <p className={chatStyles.studioNotice}>{studioNotice}</p>}</div>}</section>}

        {active === "settings" && <section className={styles.contentPage}><div className={styles.pageIntro}><div><span className={styles.sectionKicker}>شخصی‌سازی تجربه</span><h1>{uiLanguage === "en" ? "Settings" : uiLanguage === "es" ? "Ajustes" : "تنظیمات"}</h1><p>{uiLanguage === "en" ? "Choose how Lingua Quest appears on your device." : uiLanguage === "es" ? "Personaliza el idioma y el sonido de la aplicación." : "زبان رابط برنامه و تنظیمات صدا را انتخاب کن."}</p></div></div><article className={styles.audioToolCard}>
  <div className={styles.audioToolHead}>
    <div><Volume2 size={20}/></div>
    <section><strong>صدای طبیعی اسپانیاییِ اسپانیا</strong><span>PocketTTS · Lola · es-ES</span></section>
  </div>
  <p className={styles.modalNote}>این موتور عصبی آفلاین از صدای Lola با لهجهٔ اسپانیاییِ اسپانیا استفاده می‌کند. بارگیری نخست حدود ۱۲۱ مگابایت است؛ پس از آماده‌سازی، گفتار روی دستگاه تولید می‌شود و برای هر بار پخش هزینهٔ API ندارد. خط‌های گویندهٔ مرد در استودیو از صدای es-ES انتخاب‌شدهٔ دستگاه استفاده می‌کنند. متن برای تولید صدا به سرور ارسال نمی‌شود، اما MediaPipe ممکن است آمار فنی و عملکرد استفاده از SDK را جمع‌آوری کند.</p>
  {naturalVoiceStatus === "loading" && <p className={styles.modalNote}>در حال دریافت و آماده‌سازی مدل؛ صفحه را نبند.</p>}
  {naturalVoiceStatus === "ready" && <p className={styles.modalNote}>صدای طبیعی Lola با لهجهٔ es-ES آماده است.</p>}
  {naturalVoiceError && <p className={styles.emptyState}>{naturalVoiceError} صدای دستگاه همچنان به‌عنوان جایگزین در دسترس است.</p>}
  <div className={styles.audioActions}>
    {naturalVoiceStatus !== "disabled" && <Button onClick={activateNaturalSpanishVoice} disabled={naturalVoiceStatus === "loading"}>{naturalVoiceStatus === "loading" ? "در حال آماده‌سازی..." : "بارگیری / آماده‌سازی دوباره"}</Button>}
    {naturalVoiceStatus === "disabled" && <Button onClick={activateNaturalSpanishVoice}>دانلود و فعال‌سازی صدای طبیعی · ۱۲۱ مگابایت</Button>}
    {naturalVoiceStatus !== "disabled" && <Button variant="secondary" onClick={playNaturalSpanishSample} disabled={naturalVoiceStatus === "loading"}>شنیدن نمونهٔ صدای انتخاب‌شده</Button>}
    {naturalVoiceStatus !== "disabled" && <Button variant="secondary" onClick={turnOffNaturalSpanishVoice} disabled={naturalVoiceStatus === "loading"}>استفاده از صدای دستگاه</Button>}
  </div>
</article><article className={styles.audioToolCard}>
  <div className={styles.audioToolHead}>
    <div><Volume2 size={20}/></div>
    <section><strong>صدای آنلاین طبیعی برای هر دو گوینده</strong><span>Google Cloud · Chirp 3 HD · es-ES</span></section>
  </div>
  <p className={styles.modalNote}>دو صدای عصبی اسپانیای اسپانیا برای گویندهٔ زن و مرد. در این حالت متن برای تولید صدا به Google Cloud فرستاده می‌شود. کلید خصوصی حساب سرویس فقط روی سرور می‌ماند؛ برای فعال‌کردن باید GOOGLE_TTS_SERVICE_ACCOUNT_JSON را در تنظیمات سرور قرار بدهی. Google برای Chirp 3 HD تا ۱ میلیون نویسه در ماه رایگان فهرست کرده و پس از آن ۳۰ دلار برای هر ۱ میلیون نویسه می‌گیرد؛ فعال‌بودن Billing لازم است.</p>
  {cloudVoiceChecking && <p className={styles.modalNote}>در حال بررسی دسترسی سرور به صدای آنلاین...</p>}
  {!cloudVoiceChecking && cloudVoiceAvailable && authState.type === "authenticated" && <div className={styles.audioActions}>
    <Button onClick={toggleCloudSpanishVoice}>{cloudVoiceEnabled ? "خاموش کردن صدای آنلاین طبیعی" : "فعال کردن صدای آنلاین طبیعی"}</Button>
    <span className={styles.modalNote}>{cloudVoiceEnabled ? "گویندهٔ زن و مرد با صدای Chirp 3 HD پخش می‌شوند." : "برای همهٔ بخش‌ها فقط با یک‌بار فعال‌سازی استفاده می‌شود."}</span>
  </div>}
  {!cloudVoiceChecking && cloudVoiceAvailable && authState.type !== "authenticated" && <p className={styles.modalNote}>برای استفاده از صدای آنلاین باید وارد حساب کاربری شوی.</p>}
  {!cloudVoiceChecking && !cloudVoiceAvailable && <p className={styles.modalNote}>این گزینه هنوز روی سرور پیکربندی نشده است. صدای آفلاین Lola و صدای دستگاه همچنان در دسترس‌اند.</p>}
</article><article className={styles.audioToolCard}><label style={{display:"grid",gap:9}}>زبان رابط برنامه<select value={uiLanguage} onChange={event=>setUiLanguage(event.target.value as UiLanguage)}><option value="fa">فارسی</option><option value="en">English</option><option value="es">Español</option></select></label><p className={styles.modalNote}>{uiLanguage === "en" ? "Your choice is saved on this device. Navigation and main section titles change language; lesson explanations and translations remain in their learning languages." : uiLanguage === "es" ? "Tu elección se guarda en este dispositivo. La navegación y los títulos principales cambian; las explicaciones y traducciones mantienen su idioma de aprendizaje." : "انتخابت روی همین دستگاه ذخیره می‌شود. زبان منو و عنوان بخش‌های اصلی تغییر می‌کند؛ متن درس‌ها و ترجمه‌های آموزشی زبان خودشان را حفظ می‌کنند."}</p><p className={styles.modalNote}>PocketTTS صدای زنانهٔ Lola را آفلاین تولید می‌کند. با فعال‌کردن صدای آنلاین، هر دو گوینده از Google Chirp 3 HD استفاده می‌کنند و متن برای ساخت صدا به سرویس گوگل فرستاده می‌شود. اگر هیچ‌کدام فعال نباشند، صدای es-ES دستگاه استفاده می‌شود. تشخیص گفتار به پشتیبانی مرورگر و اجازهٔ میکروفون وابسته است.</p><div className={styles.audioActions}><Button variant="secondary" onClick={()=>setSoundEnabled(value=>!value)}>{soundEnabled ? "خاموش کردن صدای برنامه" : "روشن کردن صدای برنامه"}</Button></div></article></section>}

        {active === "stories" && <StoryLibrary soundEnabled={soundEnabled} canTranslate={authState.type === "authenticated"} onAddWord={saveWordFromText}/>}

        {active === "audio" && <section className={styles.contentPage}><div className={styles.pageIntro}><div><span className={styles.sectionKicker}>ابزارهای گفتار و شنیدار</span><h1>{uiLanguage === "en" ? "Audio lab" : uiLanguage === "es" ? "Laboratorio de audio" : "آزمایشگاه صدا"}</h1><p>متن را به گفتار تبدیل کن یا صدایت را به متن برگردان.</p></div><div className={styles.levelChip}>es-ES</div></div><div className={styles.audioToolsGrid}><article className={styles.audioToolCard}><div className={styles.audioToolHead}><div><Volume2 size={20}/></div><section><strong>تبدیل متن به گفتار</strong><span>Text to Speech</span></section></div><textarea value={audioText} onChange={e=>setAudioText(e.target.value)} rows={5} dir="auto"/><div className={styles.audioLang}><label>صدای گوینده</label><select value={audioVoice} onChange={e=>setAudioVoice(e.target.value as "female" | "male")}><option value="female">زنانه · Lola یا Google Chirp 3 HD</option><option value="male">مردانه · Google Chirp 3 HD یا صدای دستگاه</option></select></div><label className={styles.audioRate}>سرعت پخش <input type="range" min="0.65" max="1.15" step="0.05" value={studioRate} onChange={e=>setStudioRate(Number(e.target.value))}/><b>{studioRate.toFixed(2)}×</b></label><div className={styles.audioActions}><Button onClick={()=>{setAudioPaused(false);void speakLocalSpanish(audioText, studioRate, audioVoice);}} disabled={!audioText.trim() || !soundEnabled}><Volume2 size={16}/> پخش</Button><Button variant="secondary" onClick={()=>{if(audioPaused){resumeLocalSpanish();setAudioPaused(false);}else{pauseLocalSpanish();setAudioPaused(true);}}} disabled={!soundEnabled}>{audioPaused ? "ادامه" : "مکث"}</Button><Button variant="secondary" onClick={()=>{void stopLocalSpanish();setAudioPaused(false);}}><span>توقف</span></Button></div></article><article className={styles.audioToolCard}><div className={styles.audioToolHead}><div><Mic size={20}/></div><section><strong>تبدیل گفتار به متن</strong><span>Speech to Text</span></section></div><div className={styles.audioLang}><label>زبان تشخیص</label><select value={audioLanguage} onChange={e=>setAudioLanguage(e.target.value as any)}><option value="es-ES">اسپانیایی اسپانیا</option><option value="fa-IR">فارسی</option></select></div><textarea value={audioTranscript} onChange={e=>setAudioTranscript(e.target.value)} rows={5} placeholder="متن تشخیص‌داده‌شده اینجا نمایش داده می‌شود..."/><div className={styles.audioActions}>{audioListening ? <Button onClick={stopAudioTranscription}><Square size={16}/> پایان ضبط</Button> : <Button onClick={startAudioTranscription}><Mic size={16}/> شروع ضبط</Button>}<Button variant="secondary" onClick={()=>setAudioTranscript("")}>پاک کردن متن</Button></div></article></div><div className={styles.comingNote}><Headphones size={18}/><div><strong>دربارهٔ کیفیت صدا</strong><p>PocketTTS صدای زنانهٔ Lola را آفلاین تولید می‌کند؛ برای صدای عصبی آنلاین زنانه و مردانه، گزینهٔ Google Chirp 3 HD را در تنظیمات فعال کن. صدای آنلاین به کلید سرور و اینترنت نیاز دارد. تشخیص گفتار به امکانات مرورگر و اجازهٔ میکروفون وابسته است.</p></div></div></section>}
      </main>

      <nav className={`${styles.mobileNav} ${layoutStyles.wide}`}>{navItems.slice(0, 7).map(item => {const Icon = item.icon; return <button key={item.id} onClick={() => goTo(item.id)} className={active === item.id ? styles.mobileActive : ""}><Icon size={19} /><span>{navigationLabels[uiLanguage][item.id] || item.label}</span></button>;})}</nav>

      {showAdd && <div className={styles.modalBackdrop} onClick={() => setShowAdd(false)}><div className={styles.modal} onClick={e => e.stopPropagation()}><div className={styles.modalHead}><div><span className={styles.sectionKicker}>یک کشف تازه</span><h2>افزودن واژه</h2></div><button className={styles.iconButton} onClick={() => setShowAdd(false)}><X size={19} /></button></div><><label>دستهٔ واژه<select value={newWordTag} onChange={e=>setNewWordTag(e.target.value as "واژه‌های من" | "Slang · اسپانیا")}><option value="واژه‌های من">واژه‌های من</option><option value="Slang · اسپانیا">اسلنگ اسپانیای اسپانیا</option></select></label><label>واژه یا عبارت اسپانیایی<Input autoFocus value={newSpanish} onChange={e => setNewSpanish(e.target.value)} placeholder="مثلاً: darse cuenta" /></label><label>معنی فارسی<Input value={newPersian} onChange={e => setNewPersian(e.target.value)} placeholder="مثلاً: متوجه شدن" /></label><label>معنی انگلیسی (اختیاری)<Input value={newEnglish} onChange={e => setNewEnglish(e.target.value)} placeholder="مثلاً: to realise" /></label><label>یک جمله نمونه (اختیاری)<Input value={newExample} onChange={e => setNewExample(e.target.value)} placeholder="Me he dado cuenta del error." /></label>{wordError && <div className={styles.emptyState}>{wordError}</div>}<div className={styles.modalActions}><Button variant="secondary" onClick={() => setShowAdd(false)}>انصراف</Button><Button onClick={addWord} disabled={savingWord || !newSpanish.trim() || !newPersian.trim()}>{savingWord ? "در حال ذخیره..." : <><Plus size={16} /> ذخیره در گنجینه</>}</Button></div><p className={styles.modalNote}>{authState.type === "authenticated" ? "واژه در حساب کاربری تو ذخیره می‌شود." : "در حالت مهمان، واژه‌ها روی همین دستگاه ذخیره می‌شوند و در اولین ورود بعدی به حساب کاربری منتقل خواهند شد."} واژه‌های اضافه‌شده در تمرین‌ها هم استفاده خواهند شد.</p></></div></div>}
      {toast && <div className={styles.toast}><Check size={16} />{toast}</div>}
    </div>
  );
}
