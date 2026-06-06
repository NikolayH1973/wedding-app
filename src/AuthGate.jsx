import React, { useState, useEffect } from "react";
import { supabase } from "./supabaseClient.js";
import { t } from "./texts.js";
import Login from "./Login.jsx";
import WeddingGuests from "./WeddingGuests.jsx";

// ============================================================
//  ПРИВРАТНИК (обёртка авторизации)
//  Решает, что показать:
//   - идёт проверка        → "טוען..."
//   - не вошёл (нет сессии) → экран входа Login
//   - вошёл (есть сессия)   → приложение WeddingGuests
// ============================================================
export default function AuthGate() {
  // session = данные о входе. null = не вошёл. undefined = ещё проверяем.
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    // 1) При запуске спрашиваем Supabase: есть ли активная сессия?
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    // 2) Подписываемся на изменения входа/выхода.
    //    Когда человек вошёл или вышел — этот код сработает сам
    //    и обновит экран. Не нужно перезагружать страницу.
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => setSession(session)
    );

    // 3) При закрытии — отписываемся (хорошая привычка, без утечек).
    return () => listener.subscription.unsubscribe();
  }, []);

  // Пока проверяем сессию — короткая заглушка
  if (session === undefined) {
    return <div style={loadingStyle}>{t.loading}</div>;
  }

  // Не вошёл → экран входа. Вошёл → приложение.
  return session ? <WeddingGuests /> : <Login />;
}

const loadingStyle = {
  minHeight: "100vh", display: "flex", alignItems: "center",
  justifyContent: "center", fontFamily: "'Georgia', serif",
  color: "#7c2d3a", fontSize: 18, background: "#faf6ef",
};
