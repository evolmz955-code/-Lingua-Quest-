import React, { useEffect, useState } from "react";
import { ClipboardCheck, LoaderCircle, Sparkles } from "lucide-react";
import { Button } from "./Button";
import styles from "./SessionReview.module.css";

type Message = { sender: "user" | "assistant" | "human_agent"; text: string };
type Report = { summary: string; strengths: string[]; corrections: { original: string; corrected: string; fa: string; note: string }[]; patterns: string[]; nextSteps: string[] };

export default function SessionReview({ messages, disabled = false }: { messages: Message[]; disabled?: boolean }) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setReport(null); setError(""); }, [messages.length]);

  const review = async () => {
    const useful = messages.filter(message => message.sender === "user" || message.sender === "assistant").slice(-40).map(message => ({ sender: message.sender, text: message.text.slice(0, 1800) }));
    if (!useful.some(message => message.sender === "user") || loading) return;
    setLoading(true); setError(""); setReport(null);
    try {
      const response = await fetch("/_api/chat/review", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: useful }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ساخت گزارش ناموفق بود.");
      setReport(data as Report);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "گزارش مکالمه آماده نشد."); }
    finally { setLoading(false); }
  };

  return (
    <section className={styles.wrap}>
      <div className={styles.actionRow}><div><strong><ClipboardCheck size={16}/> گزارش پایان مکالمه</strong><p>خطاهای تکراری، نسخهٔ طبیعی‌تر جمله‌ها و تمرین پیشنهادی</p></div><Button size="sm" variant="secondary" onClick={review} disabled={disabled || loading || !messages.some(message => message.sender === "user")}><Sparkles size={14}/>{loading ? <><LoaderCircle size={14} className={styles.spin}/> در حال بررسی</> : "بررسی اشتباهات من"}</Button></div>
      {error && <p className={styles.error}>{error}</p>}
      {report && <div className={styles.report}>
        <p className={styles.summary}>{report.summary}</p>
        {!!report.strengths?.length && <div><h3>نقاط قوت</h3><ul>{report.strengths.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        {!!report.corrections?.length && <div><h3>جمله‌هایی که بهتر است اصلاح شوند</h3>{report.corrections.map((item, index) => <article className={styles.correction} key={index}><small>جملهٔ تو</small><p dir="ltr">{item.original}</p><small>نسخهٔ طبیعی‌تر</small><strong dir="ltr">{item.corrected}</strong><span>{item.fa}</span><em>{item.note}</em></article>)}</div>}
        {!!report.patterns?.length && <div><h3>الگوهای قابل تمرین</h3><ul>{report.patterns.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        {!!report.nextSteps?.length && <div><h3>تمرین بعدی</h3><ul>{report.nextSteps.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
      </div>}
    </section>
  );
}