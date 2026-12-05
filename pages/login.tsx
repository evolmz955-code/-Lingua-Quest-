import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Sparkles } from "lucide-react";
import { PasswordLoginForm } from "../components/PasswordLoginForm";
import { PasswordRegisterForm } from "../components/PasswordRegisterForm";
import styles from "./login.module.css";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  return <main className={styles.page} dir="rtl">
    <div className={styles.panel}>
      <Link to="/" className={styles.brand}><span><Compass size={22}/></span><strong>Lingua Quest</strong></Link>
      <div className={styles.eyebrow}><Sparkles size={14}/> سفر یادگیری تو ادامه دارد</div>
      <h1>{mode === "login" ? "خوش برگشتی، ماجراجو!" : "به ماجراجویی خوش آمدی!"}</h1>
      <p className={styles.subtitle}>برای ذخیرهٔ واژه‌ها، ادامهٔ درس‌ها و نگهداری پیشرفتت وارد حساب شو.</p>
      <div className={styles.tabs}><button className={mode === "login" ? styles.selected : ""} onClick={() => setMode("login")}>ورود</button><button className={mode === "register" ? styles.selected : ""} onClick={() => setMode("register")}>ساخت حساب</button></div>
      {mode === "login" ? <PasswordLoginForm className={styles.form}/> : <PasswordRegisterForm className={styles.form}/>}
      <Link to="/" className={styles.back}>بازگشت به صفحه اصلی</Link>
    </div>
    <div className={styles.art}><div className={styles.artGlow}/><img src="/_cdn/static/c0647cdf-e2ad-4a1e-ba85-2851ac34a071.png" alt="راهنمای روباهی Lingua Quest"/><h2>هر واژه، یک کشف تازه.</h2><p>Aprender es una aventura.</p></div>
  </main>;
}