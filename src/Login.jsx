import React, { useState } from "react";
import { supabase } from "./supabaseClient.js";
import { t } from "./texts.js";

// ============================================================
//  ЭКРАН ВХОДА
//  Показывается, когда пользователь НЕ вошёл.
//  Принимает почту + пароль, проверяет через Supabase.
// ============================================================
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false); // идёт ли проверка

  const handleLogin = async () => {
    setError(null);
    setBusy(true);
    // Просим Supabase проверить почту+пароль.
    // Если верно — Supabase сам запомнит сессию, и обёртка AuthGate
    // увидит вход и покажет приложение.
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setError(t.loginError);
      setBusy(false);
    }
    // при успехе busy не сбрасываем — экран всё равно сменится на приложение
  };

  // Enter в поле пароля = нажать "Войти"
  const onKeyDown = (e) => {
    if (e.key === "Enter") handleLogin();
  };

  return (
    <div style={S.page} dir="rtl">
      <div style={S.card}>
        <div style={S.ring}>◇</div>
        <h1 style={S.title}>{t.appTitle}</h1>
        <p style={S.subtitle}>{t.loginTitle}</p>

        <label style={S.label}>{t.loginEmail}</label>
        <input
          style={S.input}
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <label style={S.label}>{t.loginPassword}</label>
        <input
          style={S.input}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={onKeyDown}
        />

        {error && <p style={S.error}>{error}</p>}

        <button style={S.button} onClick={handleLogin} disabled={busy}>
          {busy ? t.loading : t.loginButton}
        </button>
      </div>
    </div>
  );
}

const WINE = "#7c2d3a";
const WINE_DARK = "#5e1f2c";
const CREAM = "#faf6ef";
const GOLD = "#c9a24b";
const INK = "#2e2622";

const S = {
  page: {
    minHeight: "100vh", background: CREAM, display: "flex",
    alignItems: "center", justifyContent: "center", padding: 20,
    fontFamily: "'Georgia', serif",
  },
  card: {
    background: "#fff", borderRadius: 20, padding: "36px 28px",
    width: "100%", maxWidth: 380, textAlign: "center",
    boxShadow: "0 8px 30px rgba(124,45,58,0.12)", border: "1px solid #efe7da",
  },
  ring: { fontSize: 32, color: GOLD, marginBottom: 4 },
  title: { fontSize: 26, margin: 0, color: WINE, fontWeight: 700 },
  subtitle: { margin: "4px 0 24px", color: "#9a8b7a", fontSize: 15 },
  label: {
    display: "block", textAlign: "right", fontSize: 13,
    color: "#8a7a66", marginBottom: 6, fontWeight: 600,
  },
  input: {
    width: "100%", padding: "12px 14px", borderRadius: 10,
    border: "1px solid #e3d9c8", fontSize: 16, boxSizing: "border-box",
    background: "#fff", fontFamily: "inherit", color: INK, marginBottom: 16,
  },
  error: { color: "#b23b3b", fontSize: 14, margin: "0 0 14px" },
  button: {
    width: "100%", padding: "14px", borderRadius: 12, border: "none",
    background: `linear-gradient(135deg, ${WINE}, ${WINE_DARK})`, color: "#fff",
    fontSize: 17, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  },
};
