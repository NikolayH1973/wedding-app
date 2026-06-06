import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Конфигурация Vite — инструмента, который запускает проект локально
// и собирает его для публикации. Плагин react подключает поддержку JSX.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,  // адрес локального сервера будет http://localhost:5173
    open: true,  // автоматически откроет браузер при запуске
  },
});
