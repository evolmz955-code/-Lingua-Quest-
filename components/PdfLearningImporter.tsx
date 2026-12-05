import React, { useState } from "react";
import { FileUp, LoaderCircle, Sparkles } from "lucide-react";
import { Button } from "./Button";
import styles from "./PdfLearningImporter.module.css";

export type PdfImportMode = "vocabulary" | "grammar" | "story";

type Props = {
  mode: PdfImportMode;
  level?: "A1" | "A2" | "B1" | "B2";
  onImported: (data: any) => void | Promise<void>;
};

const modeLabels: Record<PdfImportMode, string> = {
  vocabulary: "واژه‌ها، معنی و مثال‌ها",
  grammar: "درس و نکته‌های گرامری",
  story: "داستان و ترجمهٔ جمله‌ای",
};

export default function PdfLearningImporter({ mode, level = "A2", onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const importPdf = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setNotice("در حال خواندن متن PDF روی دستگاه...");
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("حجم PDF باید کمتر از ۱۰ مگابایت باشد.");
      const buffer = await file.arrayBuffer();
      let extractedText = "";
      let pdfBase64: string | undefined;
      try {
        const pdfjs: any = await import("pdfjs-dist");
        if (pdfjs.GlobalWorkerOptions) {
          try { pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString(); }
          catch { pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`; }
        }
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: true }).promise;
        if (pdf.numPages > 30) throw new Error("برای اینکه گوشی سنگین نشود، هر بار PDF حداکثر ۳۰ صفحه باشد.");
        const pageTexts: string[] = [];
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const content = await page.getTextContent();
          const line = (content.items as any[]).map((item: any) => `${typeof item.str === "string" ? item.str : ""}${item.hasEOL ? "\n" : " "}`).join("").replace(/[ \t]+\n/g, "\n").trim();
          if (line) pageTexts.push(line);
        }
        extractedText = pageTexts.join("\n").slice(0, 28000);
      } catch (extractError) {
        if (extractError instanceof Error && extractError.message.includes("۳۰ صفحه")) throw extractError;
        setNotice("خواندن متن معمولی ممکن نشد؛ PDF برای OCR هوشمند آماده می‌شود...");
      }
      if (extractedText.trim().length < 80) {
        if (file.size > 3 * 1024 * 1024) throw new Error("این PDF احتمالاً اسکن‌شده است. برای OCR، فایل را به کمتر از ۳ مگابایت یا چند بخش کوچک‌تر تقسیم کن.");
        const bytes = new Uint8Array(buffer);
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        pdfBase64 = btoa(binary);
        setNotice("PDF تصویری است؛ هوش مصنوعی در حال خواندن صفحات با OCR است...");
      } else setNotice("متن استخراج شد؛ هوش مصنوعی در حال ساخت محتوای آموزشی است...");
      const response = await fetch("/_api/library/import", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, level, ...(pdfBase64 ? { pdfBase64 } : { text: extractedText }) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `استخراج محتوا ناموفق بود (${response.status}).`);
      try { await onImported(data); }
      catch (importError) { throw new Error(importError instanceof Error ? `فایل خوانده شد اما ذخیره در برنامه انجام نشد: ${importError.message}` : "فایل خوانده شد اما ذخیره در برنامه انجام نشد."); }
      setNotice("محتوا استخراج و به بخش مربوط اضافه شد.");
      setFile(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "خواندن PDF ناموفق بود.");
      setNotice("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.importer}>
      <div className={styles.heading}>
        <span className={styles.icon}><FileUp size={18} /></span>
        <div><strong>افزودن از فایل PDF</strong><p>استخراج {modeLabels[mode]} با کمک هوش مصنوعی</p></div>
      </div>
      <div className={styles.actions}>
        <label className={styles.fileLabel}>
          <FileUp size={15} /> انتخاب PDF
          <input type="file" accept="application/pdf,.pdf" onChange={event => { setFile(event.target.files?.[0] ?? null); setError(""); setNotice(""); }} />
        </label>
        <span className={styles.fileName}>{file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB` : "حداکثر ۱۰ مگابایت · ۳۰ صفحه"}</span>
        <Button onClick={importPdf} disabled={!file || busy}><Sparkles size={15} />{busy ? <><LoaderCircle size={15} className={styles.spin} /> در حال پردازش</> : "استخراج و افزودن"}</Button>
      </div>
      {notice && <p className={styles.notice}>{notice}</p>}
      {error && <p className={styles.error}>{error}</p>}
      <p className={styles.hint}>PDF متنی مستقیماً استخراج می‌شود؛ PDF اسکن‌شده هم با OCR هوشمند خوانده می‌شود (برای OCR حداکثر ۳ مگابایت). پردازش هوش مصنوعی از اعتبار پروژه استفاده می‌کند.</p>
    </section>
  );
}