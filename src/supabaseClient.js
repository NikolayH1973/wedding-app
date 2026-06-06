// ============================================================
//  ПОДКЛЮЧЕНИЕ К SUPABASE
//  Этот файл создаёт одно соединение с базой данных,
//  которое будет использовать всё приложение.
// ============================================================
import { createClient } from "@supabase/supabase-js";

// Берём адрес и ключ из файла .env.local.
// import.meta.env — так Vite даёт доступ к переменным окружения.
// Работают только переменные, начинающиеся с VITE_
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY;

// Защита: если ключи не найдены — сразу понятная ошибка,
// а не загадочный сбой где-то глубже.
if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Не найдены ключи Supabase. Проверь файл .env.local " +
    "(переменные VITE_SUPABASE_URL и VITE_SUPABASE_KEY)."
  );
}

// Создаём "клиент" — объект, через который читаем и пишем в базу.
// Экспортируем, чтобы другие файлы могли им пользоваться.
export const supabase = createClient(supabaseUrl, supabaseKey);