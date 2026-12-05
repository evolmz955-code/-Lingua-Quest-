import React, { useRef, useState } from "react";
import { Check, Languages, LoaderCircle, Plus } from "lucide-react";
import styles from "./InteractiveSpanishText.module.css";

type Props = {
  text: string;
  onAddWord: (spanish: string, persian: string, example: string) => Promise<void>;
  canTranslate?: boolean;
  className?: string;
};

const tokenPattern = /[\p{Script=Latin}\p{M}]+(?:[’'-][\p{Script=Latin}\p{M}]+)*|\s+|./gu;
const latinToken = /^[\p{Script=Latin}]/u;

export default function InteractiveSpanishText({
  text,
  onAddWord,
  canTranslate = true,
  className,
}: Props) {
  const [activeWord, setActiveWord] = useState("");
  const [translation, setTranslation] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const chooseWord = async (word: string) => {
    const request = ++requestId.current;
    setActiveWord(word);
    setTranslation("");
    setError("");
    if (!canTranslate) {
      setStatus("error");
      setError("برای ترجمهٔ هوشمند وارد حساب کاربری شو.");
      return;
    }

    setStatus("loading");
    try {
      const response = await fetch("/_api/language/translate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts: [word], contexts: [text], target: "fa" }),
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.translations) || !data.translations[0]) {
        throw new Error(data.error || "ترجمهٔ این واژه در دسترس نیست.");
      }
      if (request !== requestId.current) return;
      setTranslation(String(data.translations[0]));
      setStatus("ready");
    } catch (reason) {
      if (request !== requestId.current) return;
      setStatus("error");
      setError(reason instanceof Error ? reason.message : "ترجمه انجام نشد.");
    }
  };

  const addSelectedWord = async () => {
    if (!activeWord || !translation || status !== "ready") return;
    const request = requestId.current;
    setStatus("saving");
    setError("");
    try {
      await onAddWord(activeWord, translation, text);
      if (request === requestId.current) setStatus("saved");
    } catch (reason) {
      if (request !== requestId.current) return;
      setStatus("ready");
      setError(reason instanceof Error ? reason.message : "ذخیرهٔ واژه انجام نشد.");
    }
  };

  const parts = text.match(tokenPattern) ?? [text];

  return (
    <span className={[styles.wrapper, className || ""].filter(Boolean).join(" ")}>
      <span className={styles.text} dir="ltr" lang="es">
        {parts.map((part, index) => latinToken.test(part)
          ? <button key={index} type="button" className={styles.word} onClick={() => void chooseWord(part)} aria-label={"ترجمهٔ " + part}>{part}</button>
          : <React.Fragment key={index}>{part}</React.Fragment>)}
      </span>
      {activeWord && (
        <span className={styles.lookup} role="status" aria-live="polite">
          <span className={styles.lookupHead}><Languages size={14}/><b dir="ltr">{activeWord}</b></span>
          {status === "loading" && <span className={styles.message}><LoaderCircle size={13} className={styles.spin}/> در حال ترجمه...</span>}
          {error && <span className={styles.error}>{error}{!canTranslate && <> <a href="/login">ورود یا ساخت حساب</a></>}</span>}
          {(status === "ready" || status === "saving" || status === "saved") && <>
            <span className={styles.meaning} dir="rtl">{translation}</span>
            {status === "saved"
              ? <span className={styles.saved}><Check size={14}/> به گنجینه اضافه شد</span>
              : <button type="button" className={styles.addButton} onClick={() => void addSelectedWord()} disabled={status === "saving"}>{status === "saving" ? <LoaderCircle size={13} className={styles.spin}/> : <Plus size={14}/>} افزودن به گنجینه</button>}
          </>}
        </span>
      )}
    </span>
  );
}
