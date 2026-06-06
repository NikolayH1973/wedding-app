import React, { useState } from "react";
import { t } from "./texts.js";
import WeddingGuests from "./WeddingGuests.jsx";
import TablesView from "./TablesView.jsx";

// ============================================================
//  ГЛАВНЫЙ КАРКАС ПРИЛОЖЕНИЯ
//  Держит нижние вкладки и переключает между зонами:
//   - "guests" → зона Гостей (список, форма, статусы)
//   - "tables" → зона Столов (рассадка)
// ============================================================
export default function App() {
  // Активная вкладка. По умолчанию — гости.
  const [tab, setTab] = useState("guests");

  return (
    <div style={S.shell} dir="rtl">
      {/* Содержимое активной зоны.
          Обе зоны "живут" всегда, но прячем неактивную через display.
          Так список гостей не перезагружается из базы при каждом
          переключении вкладки — он остаётся в памяти. */}
      <div style={{ display: tab === "guests" ? "block" : "none" }}>
        <WeddingGuests />
      </div>
      <div style={{ display: tab === "tables" ? "block" : "none" }}>
        <TablesView />
      </div>

      {/* НИЖНИЕ ВКЛАДКИ */}
      <nav style={S.tabBar}>
        <button
          onClick={() => setTab("guests")}
          style={{ ...S.tab, ...(tab === "guests" ? S.tabActive : {}) }}>
          <span style={S.tabIcon}>👥</span>
          {t.tabGuests}
        </button>
        <button
          onClick={() => setTab("tables")}
          style={{ ...S.tab, ...(tab === "tables" ? S.tabActive : {}) }}>
          <span style={S.tabIcon}>🪑</span>
          {t.tabTables}
        </button>
      </nav>
    </div>
  );
}

const WINE = "#7c2d3a";

const S = {
  shell: {
    minHeight: "100vh",
    // отступ снизу, чтобы контент не прятался под панелью вкладок
    paddingBottom: 72,
  },
  tabBar: {
    position: "fixed", bottom: 0, insetInlineStart: 0, insetInlineEnd: 0,
    display: "flex", background: "#fff", borderTop: "1px solid #efe7da",
    boxShadow: "0 -2px 12px rgba(124,45,58,0.06)", zIndex: 50,
    maxWidth: 480, margin: "0 auto",
  },
  tab: {
    flex: 1, padding: "10px 0 12px", border: "none", background: "none",
    color: "#a99", fontSize: 13, cursor: "pointer", fontFamily: "'Georgia', serif",
    display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
  },
  tabActive: { color: WINE, fontWeight: 700 },
  tabIcon: { fontSize: 22, lineHeight: 1 },
};