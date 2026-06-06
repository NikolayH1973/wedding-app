import React, { useState, useMemo, useEffect } from "react";
import { t } from "./texts.js";
import { GROUP_KINDS, buildGroupName } from "./groups.js";
import { supabase } from "./supabaseClient.js";
import ExcelJS from "exceljs";

/* Пустая форма — начальное состояние полей */
const emptyForm = {
  last_name: "",
  last_name_2: "",
  guest_name_1: "",
  is_couple: false,
  guest_name_2: "",
  adults: 1,            // взрослых (платных)
  children: 0,          // детей (обычно бесплатных)
  phone: "",
  email: "",
  side: "",             // пусто → требует осознанного выбора
  category: "family",   // тип оставляем с дефолтом (менее критичен)
  group_kind: "",       // пусто → требует осознанного выбора
  rsvp_status: "pending",
  rsvp_updated_at: null,
  notes: "",
  // Служебный флаг: трогал ли пользователь вторую фамилию вручную.
  // Пока false — вторая фамилия автоматически копирует первую.
  _lastName2Touched: false,
};

export default function WeddingGuests() {
  // Список гостей (в памяти — пропадёт при перезагрузке, это прототип)
  const [guests, setGuests] = useState([]);
  // Открыта ли форма добавления
  const [showForm, setShowForm] = useState(false);
  // Текущее содержимое формы
  const [form, setForm] = useState(emptyForm);
  // Строка поиска
  const [search, setSearch] = useState("");
  // Фильтр по стороне
  const [sideFilter, setSideFilter] = useState("all");
  // Фильтр по статусу ответа (all / coming / pending / not_coming)
  const [statusFilter, setStatusFilter] = useState("all");
  // ID гостя, которого редактируем (null = создаём нового)
  const [editingId, setEditingId] = useState(null);
  // Идёт ли сейчас загрузка из базы
  const [loading, setLoading] = useState(true);
  // Текст ошибки базы (null = всё хорошо)
  const [dbError, setDbError] = useState(null);

  /* Загрузка всех гостей из базы.
     async — функция работает с задержкой (запрос летит в облако).
     Сортируем по дате создания: новые сверху. */
  const loadGuests = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("guests")              // из таблицы guests
      .select()                    // взять все колонки
      .order("created_at", { ascending: false }); // новые сверху

    if (error) {
      // Если база вернула ошибку — показываем её, не падаем
      setDbError(error.message);
    } else {
      setGuests(data);             // кладём гостей из базы в состояние
      setDbError(null);
    }
    setLoading(false);
  };

  /* useEffect с пустым массивом [] = "выполни ОДИН раз при открытии".
     Здесь загружаем гостей из базы сразу, как приложение открылось. */
  useEffect(() => {
    loadGuests();
  }, []);

  /* Обновление одного поля формы.
     Универсальная функция: принимает имя поля и значение. */
  const updateField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      // Логика "Один / Пара":
      //  - управляет дефолтом "взрослых" (1 или 2)
      //  - при "Один" стираем данные второго
      if (field === "is_couple") {
        if (value === false) {
          next.guest_name_2 = "";
          next.last_name_2 = "";
          next.adults = 1;
        } else {
          next.adults = 2;
          // при включении пары: вторая фамилия по умолчанию = первой
          if (!next._lastName2Touched) next.last_name_2 = next.last_name;
        }
      }
      // Авто-подстановка второй фамилии: пока её не трогали вручную,
      // она зеркалит первую. Это "умный дефолт".
      if (field === "last_name" && !prev._lastName2Touched) {
        next.last_name_2 = value;
      }
      // Если пользователь сам изменил вторую фамилию — "отвязываем" её,
      // ставим флаг, чтобы авто-подстановка больше не перезаписывала.
      if (field === "last_name_2") {
        next._lastName2Touched = true;
      }
      // Логика: "Друзья пары" — это общая группа, сторона всегда "Общее"
      if (field === "group_kind") {
        const kind = GROUP_KINDS.find((k) => k.value === value);
        if (kind && !kind.bound) {
          next.side = "common";
        }
      }
      // Логика: если в форме сменили статус — фиксируем дату изменения
      if (field === "rsvp_status" && value !== prev.rsvp_status) {
        next.rsvp_updated_at = new Date().toISOString();
      }
      return next;
    });
  };

  /* Изменение числа в степпере (+1 / −1) с защитой от выхода за границы.
     min — нижний предел (для взрослых 1, для детей 0). */
  const stepValue = (field, delta, min) => {
    setForm((prev) => {
      const current = Number(prev[field] || 0);
      const next = Math.max(min, current + delta); // не опускаемся ниже min
      return { ...prev, [field]: next };
    });
  };

  /* Открыть форму для НОВОГО гостя */
  const openNew = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(true);
  };

  /* Выход из аккаунта. После выхода AuthGate сам покажет экран входа. */
  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  /* Открыть форму для РЕДАКТИРОВАНИЯ существующего гостя.
     Загружаем его данные в форму и запоминаем его id. */
  const openEdit = (guest) => {
    // При редактировании считаем вторую фамилию "уже тронутой",
    // чтобы авто-подстановка не затёрла существующее значение.
    setForm({ ...guest, _lastName2Touched: true });
    setEditingId(guest.id);
    setShowForm(true);
  };

  /* Сохранение: создаёт нового ИЛИ обновляет существующего В БАЗЕ.
     async, потому что запрос летит в облако и надо дождаться ответа. */
  const handleSave = async () => {
    if (!form.last_name.trim() || !form.guest_name_1.trim() || !form.phone.trim()) {
      alert("נא למלא שם משפחה, שם פרטי וטלפון");
      return;
    }
    // Сторона и группа обязательны — нельзя проскочить на дефолте
    if (!form.side || !form.group_kind) {
      alert(t.fillSideGroup);
      return;
    }

    // Готовим данные для базы. Убираем служебное поле _lastName2Touched —
    // его нет в таблице, это внутренний флаг формы.
    const { _lastName2Touched, ...guestData } = form;

    if (editingId) {
      // ОБНОВЛЕНИЕ существующего: update ... where id = editingId
      const { error } = await supabase
        .from("guests")
        .update(guestData)
        .eq("id", editingId);   // eq = "where id равно editingId"
      if (error) { alert("שגיאה בשמירה: " + error.message); return; }
    } else {
      // СОЗДАНИЕ нового: insert. id и created_at база проставит сама.
      const { error } = await supabase
        .from("guests")
        .insert({ ...guestData, added_by: "אני" });
      if (error) { alert("שגיאה בשמירה: " + error.message); return; }
    }

    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    await loadGuests();   // перечитываем список из базы, чтобы показать изменения
  };

  /* Быстрая смена статуса прямо из карточки (один тап) — пишем в базу.
     Оптимистичное обновление: сразу меняем на экране, потом в базе. */
  const quickSetStatus = async (id, status) => {
    const newDate = new Date().toISOString();
    // Сначала обновляем экран мгновенно (чтобы не ждать облако)
    setGuests((prev) =>
      prev.map((g) =>
        g.id === id ? { ...g, rsvp_status: status, rsvp_updated_at: newDate } : g
      )
    );
    // Потом сохраняем в базу
    const { error } = await supabase
      .from("guests")
      .update({ rsvp_status: status, rsvp_updated_at: newDate })
      .eq("id", id);
    // Если база отклонила — перечитываем, чтобы экран совпал с реальностью
    if (error) { alert("שגיאה: " + error.message); await loadGuests(); }
  };

  /* Удаление с подтверждением — удаляем из базы */
  const handleDelete = async (id) => {
    if (!window.confirm(t.deleteConfirm)) return;
    const { error } = await supabase.from("guests").delete().eq("id", id);
    if (error) { alert("שגיאה במחיקה: " + error.message); return; }
    await loadGuests();   // перечитываем список после удаления
  };

  /* Подсчёт итогов — useMemo: пересчитывается только когда меняется список.
     Теперь считаем взрослых и детей отдельно (за детей не платят). */
  const stats = useMemo(() => {
    const adultsOf = (g) => Number(g.adults || 0);
    const childrenOf = (g) => Number(g.children || 0);
    const peopleOf = (g) => adultsOf(g) + childrenOf(g);
    // Срез 1: сколько людей
    const adults = guests.reduce((s, g) => s + adultsOf(g), 0);
    const children = guests.reduce((s, g) => s + childrenOf(g), 0);
    const total = adults + children;
    // Срез 2: по статусам (считаем в ЛЮДЯХ, не в записях — важно для зала)
    const sumByStatus = (status) =>
      guests.filter((g) => g.rsvp_status === status).reduce((s, g) => s + peopleOf(g), 0);
    const coming = sumByStatus("coming");
    const pending = sumByStatus("pending");
    const notComing = sumByStatus("not_coming");
    return { total, adults, children, coming, pending, notComing };
  }, [guests]);

  /* Фильтрованный список для отображения */
  const visibleGuests = useMemo(() => {
    return guests.filter((g) => {
      const matchSide = sideFilter === "all" || g.side === sideFilter;
      const matchStatus = statusFilter === "all" || g.rsvp_status === statusFilter;
      const haystack = `${g.last_name} ${g.last_name_2 || ""} ${g.guest_name_1} ${g.guest_name_2}`.toLowerCase();
      const matchSearch = haystack.includes(search.toLowerCase());
      return matchSide && matchStatus && matchSearch;
    });
  }, [guests, search, sideFilter, statusFilter]);

  /* Хелперы для отображения значений на русском */
  const sideLabel = (s) =>
    ({ bride: t.sideBride, groom: t.sideGroom, common: t.sideCommon }[s]);
  const catLabel = (c) =>
    ({ family: t.catFamily, friend: t.catFriend, colleague: t.catColleague }[c]);
  const rsvpLabel = (r) =>
    ({ pending: t.rsvpPending, coming: t.rsvpComing, not_coming: t.rsvpNotComing }[r]);
  const rsvpIcon = (r) =>
    ({ pending: "⏳", coming: "✓", not_coming: "✕" }[r]);

  /* Экспорт в Excel через ExcelJS. Выгружает ТЕКУЩИЙ отфильтрованный
     список + строку итогов. С форматированием и RTL (справа налево). */
  const handleExport = async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("אורחים", {
      // views с rightToLeft: лист откроется справа налево (для иврита)
      views: [{ rightToLeft: true }],
    });

    // Заголовки колонок + ширина. key — внутреннее имя для заполнения.
    ws.columns = [
      { header: t.colLastName,  key: "last_name",   width: 16 },
      { header: t.colFirstName, key: "first_name",  width: 14 },
      { header: t.colLastName2, key: "last_name_2", width: 14 },
      { header: t.colFirstName2,key: "first_name_2",width: 14 },
      { header: t.colPhone,     key: "phone",       width: 16 },
      { header: t.colEmail,     key: "email",       width: 20 },
      { header: t.colSide,      key: "side",        width: 10 },
      { header: t.colCategory,  key: "category",    width: 10 },
      { header: t.colGroup,     key: "group",       width: 18 },
      { header: t.colAdults,    key: "adults",      width: 10 },
      { header: t.colChildren,  key: "children",    width: 8 },
      { header: t.colTotal,     key: "total",       width: 8 },
      { header: t.colStatus,    key: "status",      width: 12 },
      { header: t.colTable,     key: "table",       width: 8 },
      { header: t.colNotes,     key: "notes",       width: 20 },
    ];

    // Заполняем строки гостями
    visibleGuests.forEach((g) => {
      ws.addRow({
        last_name: g.last_name,
        first_name: g.guest_name_1,
        last_name_2: g.last_name_2 || "",
        first_name_2: g.guest_name_2 || "",
        phone: g.phone,
        email: g.email || "",
        side: sideLabel(g.side),
        category: catLabel(g.category),
        group: buildGroupName(g.side, g.group_kind),
        adults: Number(g.adults || 0),
        children: Number(g.children || 0),
        total: Number(g.adults || 0) + Number(g.children || 0),
        status: rsvpLabel(g.rsvp_status),
        table: g.table_number || "",
        notes: g.notes || "",
      });
    });

    // Итоги
    const sumAdults = visibleGuests.reduce((s, g) => s + Number(g.adults || 0), 0);
    const sumChildren = visibleGuests.reduce((s, g) => s + Number(g.children || 0), 0);
    const sumComing = visibleGuests
      .filter((g) => g.rsvp_status === "coming")
      .reduce((s, g) => s + Number(g.adults || 0) + Number(g.children || 0), 0);

    ws.addRow({}); // пустая строка-разделитель
    const totalRow = ws.addRow({
      last_name: t.totalRow,
      adults: sumAdults,
      children: sumChildren,
      total: sumAdults + sumChildren,
      status: `${t.comingRow}: ${sumComing}`,
    });

    // --- ФОРМАТИРОВАНИЕ ---
    const WINE = "FF7C2D3A";  // винный (формат ARGB: FF + hex без #)
    const GOLD = "FFF3EDE2";  // светло-золотой фон строки итогов

    // Шапка: винный фон, белый жирный текст, по центру
    const headerRow = ws.getRow(1);
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WINE } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 12 };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = thinBorder();
    });
    headerRow.height = 22;

    // Рамки у всех ячеек с данными
    for (let r = 2; r <= visibleGuests.length + 1; r++) {
      ws.getRow(r).eachCell((cell) => { cell.border = thinBorder(); });
    }

    // Строка итогов: золотой фон, жирный текст
    totalRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GOLD } };
      cell.font = { bold: true, color: { argb: WINE } };
      cell.border = thinBorder();
    });

    // --- СКАЧИВАНИЕ ---
    // Имя файла из активных фильтров
    const parts = ["wedding-guests"];
    if (sideFilter !== "all") parts.push(sideFilter);
    if (statusFilter !== "all") parts.push(statusFilter);
    parts.push(new Date().toISOString().slice(0, 10));

    // ExcelJS создаёт файл в памяти (buffer), мы превращаем его в скачивание
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${parts.join("-")}.xlsx`;
    a.click();
    URL.revokeObjectURL(url); // освобождаем память
  };
  /* Форматируем ISO-дату в короткое "15.08". Если даты нет — пусто. */
  const formatDate = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  /* Собираем полное имя ОДНОЙ строкой: "Фамилия, Имя" или "Фамилия, Имя ו Имя2".
     Одна цельная строка ведёт себя в RTL предсказуемо, в отличие от
     склейки из нескольких JSX-кусков с запятой между ними. */
  const fullName = (g) => {
    let name = `${g.last_name}, ${g.guest_name_1}`;
    if (g.guest_name_2) {
      // если у второго своя фамилия — показываем её, иначе только имя
      const ln2 = g.last_name_2 && g.last_name_2 !== g.last_name ? `${g.last_name_2}, ` : "";
      name += ` ו${ln2}${g.guest_name_2}`;
    }
    return name;
  };
  /* Сколько всего людей в записи = взрослые + дети */
  const peopleCount = (g) => Number(g.adults || 0) + Number(g.children || 0);

  return (
    <div style={S.page} dir="rtl">

      {/* ШАПКА */}
      <header style={S.header}>
        <button style={S.logoutBtn} onClick={handleLogout}>{t.logout}</button>
        <div style={S.ring}>◇</div>
        <h1 style={S.title}>{t.appTitle}</h1>
        <p style={S.subtitle}>{t.appSubtitle}</p>
      </header>

      {/* СЧЁТЧИКИ — строка 1: сколько людей */}
      <div style={S.statsRow}>
        <div style={S.statCard}>
          <div style={S.statNum}>{stats.total}</div>
          <div style={S.statLabel}>{t.totalPeople}</div>
        </div>
        <div style={S.statCard}>
          <div style={S.statNum}>{stats.adults}</div>
          <div style={S.statLabel}>{t.adultsCount}</div>
        </div>
        <div style={S.statCard}>
          <div style={S.statNum}>{stats.children}</div>
          <div style={S.statLabel}>{t.childrenCount}</div>
        </div>
      </div>

      {/* СЧЁТЧИКИ — строка 2: статусы (кликабельные = фильтр).
          Клик переключает фильтр, повторный клик по активному — сбрасывает. */}
      <div style={S.statsRow}>
        <div
          onClick={() => setStatusFilter(statusFilter === "coming" ? "all" : "coming")}
          style={{
            ...S.statCard, ...S.statCardClickable, ...S.statCardComing,
            ...(statusFilter === "coming" ? S.statCardSelected : {}),
          }}>
          <div style={S.statNum}>{stats.coming}</div>
          <div style={S.statLabel}>{t.comingCount}</div>
        </div>
        <div
          onClick={() => setStatusFilter(statusFilter === "pending" ? "all" : "pending")}
          style={{
            ...S.statCard, ...S.statCardClickable,
            ...(statusFilter === "pending" ? S.statCardSelectedPending : {}),
          }}>
          <div style={S.statNum}>{stats.pending}</div>
          <div style={S.statLabel}>{t.pendingCount}</div>
        </div>
        <div
          onClick={() => setStatusFilter(statusFilter === "not_coming" ? "all" : "not_coming")}
          style={{
            ...S.statCard, ...S.statCardClickable,
            ...(statusFilter === "not_coming" ? S.statCardSelectedNot : {}),
          }}>
          <div style={S.statNum}>{stats.notComing}</div>
          <div style={S.statLabel}>{t.rsvpNotComing}</div>
        </div>
      </div>

      {/* ПОИСК + ФИЛЬТР */}
      <div style={S.controls}>
        <input
          style={S.search}
          placeholder={t.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div style={S.filterRow}>
          {[
            { v: "all", l: t.filterAll },
            { v: "bride", l: t.sideBride },
            { v: "groom", l: t.sideGroom },
            { v: "common", l: t.sideCommon },
          ].map((f) => (
            <button
              key={f.v}
              onClick={() => setSideFilter(f.v)}
              style={{
                ...S.chip,
                ...(sideFilter === f.v ? S.chipActive : {}),
              }}
            >
              {f.l}
            </button>
          ))}
        </div>
      </div>

      {/* КНОПКИ: добавить + экспорт */}
      <button style={S.addBtn} onClick={openNew}>
        + {t.addGuest}
      </button>
      <button style={S.exportBtn} onClick={handleExport}>
        ⬇ {t.exportExcel}
      </button>

      {/* СПИСОК ГОСТЕЙ */}
      <div style={S.list}>
        {/* Показываем статус загрузки / ошибки базы */}
        {loading && <p style={S.empty}>טוען...</p>}
        {dbError && <p style={{ ...S.empty, color: "#b23b3b" }}>שגיאה: {dbError}</p>}
        {!loading && !dbError && visibleGuests.length === 0 && (
          <p style={S.empty}>{t.emptyList}</p>
        )}
        {visibleGuests.map((g) => (
          <div key={g.id} style={S.card} className="guest-card">
            {/* Верхняя часть карточки — тап открывает редактирование */}
            <div style={S.cardTop} onClick={() => openEdit(g)}>
              <div style={S.cardMain}>
                <div style={S.cardName}>
                  <span style={S.nameText}>{fullName(g)}</span>
                </div>
                <div style={S.countBadges}>
                  <span style={S.countBadge}>👤 {Number(g.adults || 0)}</span>
                  {Number(g.children || 0) > 0 && (
                    <span style={S.countBadge}>🧒 {Number(g.children)}</span>
                  )}
                </div>
                <div style={S.cardMeta}>
                  {sideLabel(g.side)} · {catLabel(g.category)} · {buildGroupName(g.side, g.group_kind)}
                </div>
                <div style={S.cardPhone}>{g.phone}</div>
              </div>
              <button
                style={S.delBtn}
                onClick={(e) => { e.stopPropagation(); handleDelete(g.id); }}>
                ✕
              </button>
            </div>

            {/* Нижняя панель — быстрая смена статуса в один тап */}
            <div style={S.statusBar}>
              <span style={S.quickLabel}>
                {t.quickStatus}
                {g.rsvp_updated_at && (
                  <span style={S.dateHint}> · {t.statusChanged} {formatDate(g.rsvp_updated_at)}</span>
                )}
              </span>
              <div style={S.statusBtns}>
                {[
                  { v: "coming", icon: "✓" },
                  { v: "pending", icon: "⏳" },
                  { v: "not_coming", icon: "✕" },
                ].map((s) => (
                  <button
                    key={s.v}
                    onClick={() => quickSetStatus(g.id, s.v)}
                    style={{
                      ...S.statusBtn,
                      ...(g.rsvp_status === s.v ? rsvpStyle(s.v) : {}),
                      ...(g.rsvp_status === s.v ? S.statusBtnActive : {}),
                    }}>
                    {s.icon}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* МОДАЛЬНОЕ ОКНО ФОРМЫ */}
      {showForm && (
        <div style={S.overlay} onClick={() => setShowForm(false)}>
          <div style={S.modal} onClick={(e) => e.stopPropagation()} className="modal-in">
            <h2 style={S.modalTitle}>{editingId ? t.editGuest : t.newGuest}</h2>

            <Field label={`${t.lastName} *`}>
              <input style={S.input} value={form.last_name}
                onChange={(e) => updateField("last_name", e.target.value)} />
            </Field>

            <Field label={`${t.firstName} *`}>
              <input style={S.input} value={form.guest_name_1}
                onChange={(e) => updateField("guest_name_1", e.target.value)} />
            </Field>

            {/* Переключатель один / пара */}
            <div style={S.toggleRow}>
              <button
                onClick={() => updateField("is_couple", false)}
                style={{ ...S.toggle, ...(!form.is_couple ? S.toggleActive : {}) }}>
                {t.single}
              </button>
              <button
                onClick={() => updateField("is_couple", true)}
                style={{ ...S.toggle, ...(form.is_couple ? S.toggleActive : {}) }}>
                {t.couple}
              </button>
            </div>

            {/* Имя и фамилия второго — появляются ТОЛЬКО если выбрана пара */}
            {form.is_couple && (
              <>
                <Field label={t.secondName}>
                  <input style={S.input} value={form.guest_name_2}
                    onChange={(e) => updateField("guest_name_2", e.target.value)} />
                </Field>
                <Field label={t.lastName2}>
                  <input style={S.input} value={form.last_name_2}
                    onChange={(e) => updateField("last_name_2", e.target.value)} />
                </Field>
              </>
            )}

            {/* Взрослые и дети — степперы в ряд. Всего = их сумма. */}
            <div style={S.countRow}>
              <div style={{ flex: 1 }}>
                <Field label={t.adults}>
                  <div style={S.stepper}>
                    <button style={S.stepBtn} onClick={() => stepValue("adults", -1, 1)}>−</button>
                    <span style={S.stepNum}>{form.adults}</span>
                    <button style={S.stepBtn} onClick={() => stepValue("adults", +1, 1)}>+</button>
                  </div>
                </Field>
              </div>
              <div style={{ flex: 1 }}>
                <Field label={t.children}>
                  <div style={S.stepper}>
                    <button style={S.stepBtn} onClick={() => stepValue("children", -1, 0)}>−</button>
                    <span style={S.stepNum}>{form.children}</span>
                    <button style={S.stepBtn} onClick={() => stepValue("children", +1, 0)}>+</button>
                  </div>
                </Field>
              </div>
            </div>

            <Field label={`${t.phone} *`}>
              <input style={S.input} value={form.phone} inputMode="tel"
                onChange={(e) => updateField("phone", e.target.value)} />
            </Field>

            <Field label={t.email}>
              <input style={S.input} value={form.email} inputMode="email"
                onChange={(e) => updateField("email", e.target.value)} />
            </Field>

            <Field label={`${t.side} *`}>
              <div style={S.sideButtons}>
                {[
                  { v: "bride", l: t.sideBride },
                  { v: "groom", l: t.sideGroom },
                  { v: "common", l: t.sideCommon },
                ].map((opt) => (
                  <button
                    key={opt.v}
                    onClick={() => updateField("side", opt.v)}
                    style={{
                      ...S.sideBtn,
                      ...(form.side === opt.v ? S.sideBtnActive : {}),
                    }}>
                    {opt.l}
                  </button>
                ))}
              </div>
            </Field>

            <Field label={t.category}>
              <select style={S.input} value={form.category}
                onChange={(e) => updateField("category", e.target.value)}>
                <option value="family">{t.catFamily}</option>
                <option value="friend">{t.catFriend}</option>
                <option value="colleague">{t.catColleague}</option>
              </select>
            </Field>

            <Field label={`${t.groupKind} *`}>
              <select style={S.input} value={form.group_kind}
                onChange={(e) => updateField("group_kind", e.target.value)}>
                <option value="">{t.choose}</option>
                {GROUP_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
              {/* Предпросмотр показываем ТОЛЬКО когда выбраны и сторона, и группа */}
              {form.side && form.group_kind && (
                <div style={S.preview}>
                  → {buildGroupName(form.side, form.group_kind)}
                </div>
              )}
            </Field>

            <Field label={t.rsvp}>
              <select style={S.input} value={form.rsvp_status}
                onChange={(e) => updateField("rsvp_status", e.target.value)}>
                <option value="pending">{t.rsvpPending}</option>
                <option value="coming">{t.rsvpComing}</option>
                <option value="not_coming">{t.rsvpNotComing}</option>
              </select>
            </Field>

            <Field label={t.notes}>
              <textarea style={{ ...S.input, minHeight: 60 }} value={form.notes}
                onChange={(e) => updateField("notes", e.target.value)} />
            </Field>

            <div style={S.modalButtons}>
              <button style={S.cancelBtn} onClick={() => { setForm(emptyForm); setEditingId(null); setShowForm(false); }}>
                {t.cancel}
              </button>
              <button style={S.saveBtn} onClick={handleSave}>
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* Тонкая серая рамка для ячеек Excel (со всех сторон) */
function thinBorder() {
  const side = { style: "thin", color: { argb: "FFD9CFC0" } };
  return { top: side, left: side, bottom: side, right: side };
}

/* Маленький компонент-обёртка для поля формы (подпись + содержимое) */
function Field({ label, children }) {
  return (
    <div style={S.field}>
      <label style={S.label}>{label}</label>
      {children}
    </div>
  );
}

/* Цвет бейджа статуса в зависимости от значения */
function rsvpStyle(status) {
  if (status === "coming") return { background: "#e7f3ec", color: "#2d7a4b" };
  if (status === "not_coming") return { background: "#fbeaea", color: "#b23b3b" };
  return { background: "#f3ede2", color: "#8a7a55" };
}

/* ============================================================
   СТИЛИ
   Палитра: тёплый кремовый фон + бордовый/винный акцент.
   Намеренно НЕ "AI-фиолетовый" — праздничная, тёплая гамма.
   ============================================================ */
const WINE = "#7c2d3a";
const WINE_DARK = "#5e1f2c";
const CREAM = "#faf6ef";
const GOLD = "#c9a24b";
const INK = "#2e2622";

const S = {
  page: {
    minHeight: "100vh", background: CREAM, color: INK,
    fontFamily: "'Georgia', serif", maxWidth: 480, margin: "0 auto",
    padding: "0 16px 40px", boxSizing: "border-box",
  },
  header: { textAlign: "center", padding: "32px 0 20px", position: "relative" },
  logoutBtn: {
    position: "absolute", top: 16, insetInlineStart: 0,
    background: "none", border: "1px solid #e3d9c8", borderRadius: 10,
    color: "#8a7a66", fontSize: 13, padding: "6px 12px", cursor: "pointer",
    fontFamily: "inherit",
  },
  ring: { fontSize: 32, color: GOLD, marginBottom: 4 },
  title: { fontSize: 30, margin: 0, color: WINE, letterSpacing: 0.5, fontWeight: 700 },
  subtitle: { margin: "4px 0 0", color: "#9a8b7a", fontSize: 15, fontStyle: "italic" },

  statsRow: { display: "flex", gap: 10, marginBottom: 10 },
  statCard: {
    flex: 1, background: "#fff", borderRadius: 14, padding: "14px 8px",
    textAlign: "center", boxShadow: "0 2px 10px rgba(124,45,58,0.06)",
    border: "1px solid #efe7da",
  },
  statCardAccent: { background: WINE, color: "#fff", border: "none" },
  statCardComing: { background: "#2d7a4b", color: "#fff", border: "none" },
  statCardClickable: { cursor: "pointer", transition: "transform 0.1s, box-shadow 0.15s" },
  statCardSelected: {
    boxShadow: "0 0 0 3px #1a5d36", transform: "translateY(-2px)",
  },
  statCardSelectedPending: {
    background: "#f3ede2", boxShadow: "0 0 0 3px #c9a24b", transform: "translateY(-2px)",
  },
  statCardSelectedNot: {
    background: "#fbeaea", boxShadow: "0 0 0 3px #b23b3b", transform: "translateY(-2px)",
  },
  statNum: { fontSize: 26, fontWeight: 700, lineHeight: 1 },
  statLabel: { fontSize: 11, marginTop: 4, opacity: 0.8 },

  controls: { marginBottom: 14 },
  search: {
    width: "100%", padding: "12px 14px", borderRadius: 12,
    border: "1px solid #e3d9c8", fontSize: 15, boxSizing: "border-box",
    background: "#fff", fontFamily: "inherit",
  },
  filterRow: { display: "flex", gap: 8, marginTop: 10 },
  chip: {
    flex: 1, padding: "8px 0", borderRadius: 20, border: "1px solid #e3d9c8",
    background: "#fff", color: "#8a7a66", fontSize: 14, cursor: "pointer",
    fontFamily: "inherit",
  },
  chipActive: { background: WINE, color: "#fff", borderColor: WINE },

  addBtn: {
    width: "100%", padding: "15px", borderRadius: 14, border: "none",
    background: `linear-gradient(135deg, ${WINE}, ${WINE_DARK})`, color: "#fff",
    fontSize: 17, fontWeight: 600, cursor: "pointer", marginBottom: 10,
    boxShadow: "0 4px 14px rgba(124,45,58,0.3)", fontFamily: "inherit",
  },
  exportBtn: {
    width: "100%", padding: "13px", borderRadius: 14,
    border: `1px solid ${WINE}`, background: "#fff", color: WINE,
    fontSize: 15, fontWeight: 600, cursor: "pointer", marginBottom: 20,
    fontFamily: "inherit",
  },

  list: { display: "flex", flexDirection: "column", gap: 12 },
  empty: { textAlign: "center", color: "#b5a892", padding: "40px 0", fontStyle: "italic" },
  card: {
    background: "#fff", borderRadius: 14, padding: 16,
    boxShadow: "0 2px 10px rgba(124,45,58,0.05)", border: "1px solid #efe7da",
  },
  cardTop: {
    display: "flex", justifyContent: "space-between", gap: 10,
    cursor: "pointer",
  },
  statusBar: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    marginTop: 12, paddingTop: 12, borderTop: "1px solid #f0e9dc",
  },
  quickLabel: { fontSize: 12, color: "#a99", flexShrink: 1 },
  dateHint: { color: "#bba", fontStyle: "italic" },
  statusBtns: { display: "flex", gap: 6 },
  statusBtn: {
    width: 38, height: 32, borderRadius: 9, border: "1px solid #e8dfce",
    background: "#faf7f1", color: "#b0a290", fontSize: 14, cursor: "pointer",
    fontFamily: "inherit",
  },
  statusBtnActive: { fontWeight: 700, borderColor: "transparent" },
  cardMain: { flex: 1, minWidth: 0 },
  cardName: { fontSize: 17, fontWeight: 700, color: INK, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
  nameText: { unicodeBidi: "isolate" },
  countBadges: { display: "flex", gap: 6, marginTop: 6 },
  countBadge: {
    fontSize: 13, background: "#f3ede2", color: "#7a6a48",
    padding: "3px 10px", borderRadius: 10, fontWeight: 600,
  },
  cardMeta: { fontSize: 13, color: "#9a8b7a", marginTop: 6 },
  cardPhone: { fontSize: 13, color: WINE, marginTop: 4, direction: "ltr", textAlign: "right", unicodeBidi: "isolate" },
  cardRight: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 },
  rsvpBadge: { fontSize: 12, padding: "4px 10px", borderRadius: 10, whiteSpace: "nowrap" },
  delBtn: {
    background: "none", border: "none", color: "#cbb", fontSize: 18,
    cursor: "pointer", padding: 4,
  },

  overlay: {
    position: "fixed", inset: 0, background: "rgba(46,38,34,0.5)",
    display: "flex", alignItems: "flex-end", justifyContent: "center",
    zIndex: 100, backdropFilter: "blur(2px)",
  },
  modal: {
    background: CREAM, width: "100%", maxWidth: 480, maxHeight: "92vh",
    overflowY: "auto", borderRadius: "20px 20px 0 0", padding: "24px 20px 32px",
    boxShadow: "0 -8px 30px rgba(0,0,0,0.2)",
  },
  modalTitle: { margin: "0 0 18px", color: WINE, fontSize: 22, textAlign: "center" },
  field: { marginBottom: 14 },
  countRow: { display: "flex", gap: 12 },
  stepper: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    border: "1px solid #e3d9c8", borderRadius: 10, background: "#fff",
    overflow: "hidden",
  },
  stepBtn: {
    width: 44, height: 46, border: "none", background: "#f7f1e8",
    color: WINE, fontSize: 22, cursor: "pointer", fontFamily: "inherit",
    flexShrink: 0, lineHeight: 1,
  },
  stepNum: { fontSize: 18, fontWeight: 700, color: INK, minWidth: 24, textAlign: "center" },
  preview: {
    marginTop: 6, fontSize: 14, color: WINE, fontStyle: "italic",
    fontWeight: 600, paddingInlineStart: 4,
  },
  label: { display: "block", fontSize: 13, color: "#8a7a66", marginBottom: 6, fontWeight: 600 },
  input: {
    width: "100%", padding: "12px 14px", borderRadius: 10,
    border: "1px solid #e3d9c8", fontSize: 16, boxSizing: "border-box",
    background: "#fff", fontFamily: "inherit", color: INK,
  },
  toggleRow: { display: "flex", gap: 10, marginBottom: 14 },
  sideButtons: { display: "flex", gap: 8 },
  sideBtn: {
    flex: 1, padding: "12px 4px", borderRadius: 12, border: "1px solid #e3d9c8",
    background: "#fff", color: "#8a7a66", fontSize: 15, cursor: "pointer",
    fontFamily: "inherit", transition: "all 0.15s",
  },
  sideBtnActive: {
    background: WINE, color: "#fff", borderColor: WINE, fontWeight: 600,
  },
  toggle: {
    flex: 1, padding: "12px", borderRadius: 10, border: "1px solid #e3d9c8",
    background: "#fff", color: "#8a7a66", fontSize: 15, cursor: "pointer",
    fontFamily: "inherit",
  },
  toggleActive: { background: GOLD, color: "#fff", borderColor: GOLD, fontWeight: 600 },
  modalButtons: { display: "flex", gap: 12, marginTop: 20 },
  cancelBtn: {
    flex: 1, padding: "14px", borderRadius: 12, border: "1px solid #e3d9c8",
    background: "#fff", color: "#8a7a66", fontSize: 16, cursor: "pointer",
    fontFamily: "inherit",
  },
  saveBtn: {
    flex: 2, padding: "14px", borderRadius: 12, border: "none",
    background: `linear-gradient(135deg, ${WINE}, ${WINE_DARK})`, color: "#fff",
    fontSize: 16, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  },
};
