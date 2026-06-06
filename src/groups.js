/* ============================================================
   ГРУППЫ РАССАДКИ
   ------------------------------------------------------------
   "Сути" групп — выбираются отдельно от стороны.
   Поле "bound" указывает, клеится ли к группе сторона:
     - bound: true  → "Коллеги отца" + "Невеста" = "Коллеги отца невесты"
     - bound: false → общие группы (друзья пары), сторона не клеится
   ============================================================ */
export const GROUP_KINDS = [
  { value: "family",         label: "משפחה",        bound: true  },
  { value: "friends",        label: "חברים",        bound: true  },
  { value: "couple_friends", label: "חברים של הזוג", bound: false },
  { value: "father_work",    label: "עמיתים של אבא", bound: true  },
  { value: "mother_work",    label: "עמיתים של אמא", bound: true  },
];

/* Склейка финального названия группы из стороны + сути.
   "Вычисляемое поле": не храним готовый текст, а собираем из частей (DRY).
   На иврите принадлежность строится через приставку: "חברים של הכלה". */
export function buildGroupName(side, groupKind) {
  const kind = GROUP_KINDS.find((k) => k.value === groupKind);
  if (!kind) return "";
  // "Друзья пары" или сторона "Общее" — без приставки стороны
  if (!kind.bound || side === "common") return kind.label;
  const sideWord = { bride: "הכלה", groom: "החתן" }[side] || "";
  return `${kind.label} ${sideWord}`;
}
