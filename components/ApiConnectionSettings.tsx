import React, { useState } from "react";
import { Button } from "./Button";
import { getApiBaseUrl, saveApiBaseUrl } from "../helpers/apiBase";

export default function ApiConnectionSettings() {
  const [url, setUrl] = useState(getApiBaseUrl());
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const save = () => {
    try {
      saveApiBaseUrl(url);
      setUrl(getApiBaseUrl());
      setStatus(url.trim() ? "آدرس سرور روی این دستگاه ذخیره شد." : "اتصال سرور پاک شد؛ اپ فقط از API هم‌مبدأ استفاده می‌کند.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "آدرس سرور معتبر نیست.");
    }
  };

  const test = async () => {
    setBusy(true);
    setStatus("");
    try {
      saveApiBaseUrl(url);
      const base = getApiBaseUrl();
      if (!base) throw new Error("اول آدرس سرور را وارد کن.");
      const response = await fetch(new URL("/healthz", base), { method: "GET", credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error(`سرور پاسخ مناسب نداد (HTTP ${response.status}).`);
      const result = await response.json() as { status?: string; database?: string };
      if (result.status !== "ok" || result.database !== "reachable") throw new Error("سرور در دسترس است، اما اتصال پایگاه داده آماده نیست.");
      setStatus("اتصال سرور و پایگاه داده موفق بود. حالا می‌توانی وارد حساب شوی و چت را آزمایش کنی.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "اتصال ناموفق بود. آدرس، HTTPS و تنظیمات CORS سرور را بررسی کن.");
    } finally {
      setBusy(false);
    }
  };

  return <article className="audioToolCard" style={{ marginTop: 16 }}>
    <div style={{ display: "grid", gap: 8 }}>
      <strong>اتصال سرور چت و حساب کاربری</strong>
      <span style={{ fontSize: 12, lineHeight: 1.8, opacity: 0.8 }}>برای ورود، ذخیرهٔ مکالمه‌ها و پاسخ Gemini، آدرس سرور مستقل را اینجا وارد کن. این آدرس فقط روی همین دستگاه ذخیره می‌شود. سرور باید HTTPS و CORS مخصوص اپ را فعال کرده باشد.</span>
      <label style={{ display: "grid", gap: 7, fontSize: 12 }}>
        آدرس سرور (مثلاً https://api.example.com)
        <input dir="ltr" type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://your-lingua-quest-server.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} style={{ width: "100%", boxSizing: "border-box", padding: 12, borderRadius: 10, border: "1px solid #d8cde4", background: "#fff", color: "#302044" }} />
      </label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Button onClick={save}>ذخیرهٔ آدرس</Button>
        <Button variant="secondary" onClick={test} disabled={busy}>{busy ? "در حال بررسی..." : "آزمایش اتصال"}</Button>
      </div>
      {status && <p role="status" style={{ margin: 0, fontSize: 12, lineHeight: 1.8 }}>{status}</p>}
    </div>
  </article>;
}
