import React, { useMemo, useState } from "react";
import { Volume2, WandSparkles } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";
import styles from "./VerbConjugator.module.css";

type Tense = "present" | "preterite" | "imperfect" | "future" | "conditional" | "perfect" | "subjunctive" | "imperative";
type Person = { pronoun: string; key: "yo" | "tu" | "el" | "nosotros" | "vosotros" | "ellos" };

const persons: Person[] = [
  { pronoun: "yo", key: "yo" },
  { pronoun: "tú", key: "tu" },
  { pronoun: "él / ella / usted", key: "el" },
  { pronoun: "nosotros/as", key: "nosotros" },
  { pronoun: "vosotros/as", key: "vosotros" },
  { pronoun: "ellos / ellas / ustedes", key: "ellos" },
];

const tenseNames: Record<Tense, string> = {
  present: "Presente de indicativo",
  preterite: "Pretérito indefinido",
  imperfect: "Pretérito imperfecto",
  future: "Futuro simple",
  conditional: "Condicional simple",
  perfect: "Pretérito perfecto compuesto",
  subjunctive: "Presente de subjuntivo",
  imperative: "Imperativo afirmativo",
};

const presentIrregular: Record<string, string[]> = {
  ser: ["soy", "eres", "es", "somos", "sois", "son"],
  estar: ["estoy", "estás", "está", "estamos", "estáis", "están"],
  ir: ["voy", "vas", "va", "vamos", "vais", "van"],
  tener: ["tengo", "tienes", "tiene", "tenemos", "tenéis", "tienen"],
  hacer: ["hago", "haces", "hace", "hacemos", "hacéis", "hacen"],
  decir: ["digo", "dices", "dice", "decimos", "decís", "dicen"],
  venir: ["vengo", "vienes", "viene", "venimos", "venís", "vienen"],
  poner: ["pongo", "pones", "pone", "ponemos", "ponéis", "ponen"],
  salir: ["salgo", "sales", "sale", "salimos", "salís", "salen"],
  poder: ["puedo", "puedes", "puede", "podemos", "podéis", "pueden"],
  querer: ["quiero", "quieres", "quiere", "queremos", "queréis", "quieren"],
  dormir: ["duermo", "duermes", "duerme", "dormimos", "dormís", "duermen"],
  pedir: ["pido", "pides", "pide", "pedimos", "pedís", "piden"],
  jugar: ["juego", "juegas", "juega", "jugamos", "jugáis", "juegan"],
  saber: ["sé", "sabes", "sabe", "sabemos", "sabéis", "saben"],
  ver: ["veo", "ves", "ve", "vemos", "veis", "ven"],
  dar: ["doy", "das", "da", "damos", "dais", "dan"],
};

const preteriteIrregular: Record<string, string[]> = {
  ser: ["fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"],
  ir: ["fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"],
  estar: ["estuve", "estuviste", "estuvo", "estuvimos", "estuvisteis", "estuvieron"],
  tener: ["tuve", "tuviste", "tuvo", "tuvimos", "tuvisteis", "tuvieron"],
  hacer: ["hice", "hiciste", "hizo", "hicimos", "hicisteis", "hicieron"],
  decir: ["dije", "dijiste", "dijo", "dijimos", "dijisteis", "dijeron"],
  venir: ["vine", "viniste", "vino", "vinimos", "vinisteis", "vinieron"],
  poner: ["puse", "pusiste", "puso", "pusimos", "pusisteis", "pusieron"],
  poder: ["pude", "pudiste", "pudo", "pudimos", "pudisteis", "pudieron"],
  querer: ["quise", "quisiste", "quiso", "quisimos", "quisisteis", "quisieron"],
  saber: ["supe", "supiste", "supo", "supimos", "supisteis", "supieron"],
  traer: ["traje", "trajiste", "trajo", "trajimos", "trajisteis", "trajeron"],
  dar: ["di", "diste", "dio", "dimos", "disteis", "dieron"],
  ver: ["vi", "viste", "vio", "vimos", "visteis", "vieron"],
};

const subjunctiveIrregular: Record<string, string[]> = {
  ser: ["sea", "seas", "sea", "seamos", "seáis", "sean"],
  estar: ["esté", "estés", "esté", "estemos", "estéis", "estén"],
  ir: ["vaya", "vayas", "vaya", "vayamos", "vayáis", "vayan"],
  haber: ["haya", "hayas", "haya", "hayamos", "hayáis", "hayan"],
  saber: ["sepa", "sepas", "sepa", "sepamos", "sepáis", "sepan"],
  dar: ["dé", "des", "dé", "demos", "deis", "den"],
  tener: ["tenga", "tengas", "tenga", "tengamos", "tengáis", "tengan"],
  hacer: ["haga", "hagas", "haga", "hagamos", "hagáis", "hagan"],
  decir: ["diga", "digas", "diga", "digamos", "digáis", "digan"],
  venir: ["venga", "vengas", "venga", "vengamos", "vengáis", "vengan"],
  poner: ["ponga", "pongas", "ponga", "pongamos", "pongáis", "pongan"],
  salir: ["salga", "salgas", "salga", "salgamos", "salgáis", "salgan"],
  poder: ["pueda", "puedas", "pueda", "podamos", "podáis", "puedan"],
  querer: ["quiera", "quieras", "quiera", "queramos", "queráis", "quieran"],
  dormir: ["duerma", "duermas", "duerma", "durmamos", "durmáis", "duerman"],
  pedir: ["pida", "pidas", "pida", "pidamos", "pidáis", "pidan"],
};

const futureStems: Record<string, string> = {
  tener: "tendr", salir: "saldr", poner: "pondr", venir: "vendr", poder: "podr",
  saber: "sabr", querer: "querr", hacer: "har", decir: "dir", caber: "cabr", haber: "habr",
};
const futureEndings = ["é", "ás", "á", "emos", "éis", "án"];
const conditionalEndings = ["ía", "ías", "ía", "íamos", "íais", "ían"];
const participles: Record<string, string> = { abrir: "abierto", decir: "dicho", escribir: "escrito", hacer: "hecho", morir: "muerto", poner: "puesto", romper: "roto", ver: "visto", volver: "vuelto", cubrir: "cubierto" };
const auxiliaries = ["he", "has", "ha", "hemos", "habéis", "han"];

function regularForms(verb: string, tense: Tense): string[] {
  const ending = verb.slice(-2);
  const stem = verb.slice(0, -2);
  if (!["ar", "er", "ir"].includes(ending)) return [];
  const sets: Record<string, string[]> = {
    present_ar: ["o", "as", "a", "amos", "áis", "an"],
    present_er: ["o", "es", "e", "emos", "éis", "en"],
    present_ir: ["o", "es", "e", "imos", "ís", "en"],
    preterite_ar: ["é", "aste", "ó", "amos", "asteis", "aron"],
    preterite_er: ["í", "iste", "ió", "imos", "isteis", "ieron"],
    preterite_ir: ["í", "iste", "ió", "imos", "isteis", "ieron"],
    imperfect_ar: ["aba", "abas", "aba", "ábamos", "abais", "aban"],
    imperfect_er: ["ía", "ías", "ía", "íamos", "íais", "ían"],
    imperfect_ir: ["ía", "ías", "ía", "íamos", "íais", "ían"],
    subjunctive_ar: ["e", "es", "e", "emos", "éis", "en"],
    subjunctive_er: ["a", "as", "a", "amos", "áis", "an"],
    subjunctive_ir: ["a", "as", "a", "amos", "áis", "an"],
  };
  if (tense === "present" || tense === "preterite" || tense === "imperfect" || tense === "subjunctive") {
    const key = `${tense}_${ending}`;
    return sets[key]?.map(suffix => stem + suffix) ?? [];
  }
  if (tense === "future" || tense === "conditional") {
    const base = futureStems[verb] || verb;
    const endings = tense === "future" ? futureEndings : conditionalEndings;
    return endings.map(suffix => base + suffix);
  }
  if (tense === "perfect") {
    const participle = participles[verb] || `${stem}${ending === "ar" ? "ado" : "ido"}`;
    return auxiliaries.map(auxiliary => `${auxiliary} ${participle}`);
  }
  if (tense === "imperative") {
    const present = regularForms(verb, "present");
    const subjunctive = regularForms(verb, "subjunctive");
    return ["—", present[2], subjunctive[2], subjunctive[3], `${stem}${ending === "ar" ? "ad" : ending === "er" ? "ed" : "id"}`, subjunctive[5]];
  }
  return [];
}

function conjugate(verbInput: string, tense: Tense): string[] {
  const verb = verbInput.trim().toLowerCase().replace(/\s+/g, "");
  const ending = verb.slice(-2);
  if (!["ar", "er", "ir"].includes(ending)) return [];
  const forms = regularForms(verb, tense);
  const irregular = tense === "present" ? presentIrregular[verb]
    : tense === "preterite" ? preteriteIrregular[verb]
    : tense === "subjunctive" ? subjunctiveIrregular[verb]
    : undefined;
  if (irregular) return irregular;
  if (tense === "imperfect" && verb === "ser") return ["era", "eras", "era", "éramos", "erais", "eran"];
  if (tense === "imperfect" && verb === "ir") return ["iba", "ibas", "iba", "íbamos", "ibais", "iban"];
  if (tense === "imperfect" && verb === "ver") return ["veía", "veías", "veía", "veíamos", "veíais", "veían"];
  if (tense === "perfect" && verb === "ser") return auxiliaries.map(aux => `${aux} sido`);
  if (tense === "perfect" && verb === "ir") return auxiliaries.map(aux => `${aux} ido`);
  if (tense === "imperative") {
    const overrides: Record<string, string[]> = {
      ser: ["sé", "sea", "seamos", "sed", "sean"], ir: ["ve", "vaya", "vayamos", "id", "vayan"], tener: ["ten", "tenga", "tengamos", "tened", "tengan"],
      hacer: ["haz", "haga", "hagamos", "haced", "hagan"], decir: ["di", "diga", "digamos", "decid", "digan"], venir: ["ven", "venga", "vengamos", "venid", "vengan"],
      poner: ["pon", "ponga", "pongamos", "poned", "pongan"], salir: ["sal", "salga", "salgamos", "salid", "salgan"],
    };
    const special = overrides[verb];
    if (special) return ["—", special[0], special[1], special[2], special[3], special[4]];
  }
  return forms;
}

export default function VerbConjugator({ onSpeak }: { onSpeak?: (text: string) => void }) {
  const [verb, setVerb] = useState("hablar");
  const [tense, setTense] = useState<Tense>("present");
  const [submitted, setSubmitted] = useState("hablar");
  const [error, setError] = useState("");
  const results = useMemo(() => conjugate(submitted, tense), [submitted, tense]);

  const calculate = () => {
    const clean = verb.trim().toLowerCase();
    if (!/(ar|er|ir)$/.test(clean)) { setError("مصدر فعل را کامل وارد کن؛ مثل hablar، comer یا vivir."); return; }
    const forms = conjugate(clean, tense);
    if (!forms.length) { setError("این فعل یا زمان هنوز در جدول صرف پشتیبانی نمی‌شود."); return; }
    setSubmitted(clean); setError("");
  };

  return (
    <section className={styles.panel}>
      <div className={styles.heading}><WandSparkles size={19}/><div><strong>صرف فعل اسپانیایی</strong><span>فعل را وارد کن و زمان را انتخاب کن؛ صرف‌ها فوراً ساخته می‌شوند.</span></div></div>
      <div className={styles.controls}>
        <label>مصدر فعل<Input value={verb} onChange={event => setVerb(event.target.value)} onKeyDown={event => event.key === "Enter" && calculate()} placeholder="مثلاً: hablar"/></label>
        <label>زمان فعل<select value={tense} onChange={event => setTense(event.target.value as Tense)}>{Object.entries(tenseNames).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
        <Button onClick={calculate}>صرف کن</Button>
      </div>
      {error && <p className={styles.error}>{error}</p>}
      {results.length > 0 && <div className={styles.results}><div className={styles.resultTitle}><strong>{submitted}</strong><span>{tenseNames[tense]}</span></div><div className={styles.table}>{persons.map((person, index) => <div className={styles.row} key={person.key}><span>{person.pronoun}</span><strong dir="ltr">{results[index] || "—"}</strong>{onSpeak && results[index] && <button type="button" onClick={() => onSpeak(results[index])} aria-label={`شنیدن ${results[index]}`}><Volume2 size={15}/></button>}</div>)}</div><p className={styles.note}>صرف پایهٔ زبان اسپانیاییِ اسپانیا؛ برای vosotros شکل مخصوص اسپانیا نمایش داده می‌شود. در برخی افعال تغییردهندهٔ ریشه و استثناهای کم‌کاربرد ممکن است نیاز به بررسی فرهنگ فعل باشد.</p></div>}
    </section>
  );
}