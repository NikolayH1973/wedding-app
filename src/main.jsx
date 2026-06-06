import React from "react";
import ReactDOM from "react-dom/client";
import WeddingGuests from "./WeddingGuests.jsx";
import "./index.css";

// Находим пустой <div id="root"> из index.html и "вешаем" в него приложение.
// React.StrictMode — режим, который помогает ловить ошибки при разработке.
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <WeddingGuests />
  </React.StrictMode>
);
