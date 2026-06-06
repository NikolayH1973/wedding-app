import React from "react";
import { t } from "./texts.js";

// ============================================================
//  ЗОНА "СТОЛЫ" — пока заглушка.
//  В Шаге 2 здесь появится: список групп с подсчётом людей,
//  назначение столов, контроль вместимости.
// ============================================================
export default function TablesView() {
  return (
    <div style={S.wrap} dir="rtl">
      <div style={S.ring}>🪑</div>
      <h2 style={S.title}>{t.tablesSoon}</h2>
      <p style={S.hint}>{t.tablesSoonHint}</p>
    </div>
  );
}

const S = {
  wrap: {
    minHeight: "60vh", display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", textAlign: "center",
    padding: 24, fontFamily: "'Georgia', serif",
  },
  ring: { fontSize: 48, marginBottom: 12 },
  title: { color: "#7c2d3a", fontSize: 22, margin: "0 0 8px" },
  hint: { color: "#9a8b7a", fontSize: 15, margin: 0, maxWidth: 280 },
};
