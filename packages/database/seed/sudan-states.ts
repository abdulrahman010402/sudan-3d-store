/** 18 states of Sudan with capitals (Arabic). Used for Zone B (intercity) rows. */
export const STATES: { state: string; capital: string }[] = [
  { state: "الخرطوم", capital: "الخرطوم" },
  { state: "الجزيرة", capital: "ود مدني" },
  { state: "النيل الأبيض", capital: "ربك" },
  { state: "سنار", capital: "سنجة" },
  { state: "النيل الأزرق", capital: "الدمازين" },
  { state: "القضارف", capital: "القضارف" },
  { state: "كسلا", capital: "كسلا" },
  { state: "البحر الأحمر", capital: "بورتسودان" },
  { state: "نهر النيل", capital: "الدامر" },
  { state: "الشمالية", capital: "دنقلا" },
  { state: "شمال كردفان", capital: "الأبيض" },
  { state: "جنوب كردفان", capital: "كادقلي" },
  { state: "غرب كردفان", capital: "الفولة" },
  { state: "شمال دارفور", capital: "الفاشر" },
  { state: "جنوب دارفور", capital: "نيالا" },
  { state: "وسط دارفور", capital: "زالنجي" },
  { state: "شرق دارفور", capital: "الضعين" },
  { state: "غرب دارفور", capital: "الجنينة" },
];

/** Extra intercity cities named in doc section 1.3 (besides state capitals). */
export const EXTRA_CITIES: { state: string; city: string }[] = [
  { state: "نهر النيل", city: "بربر" },
  { state: "نهر النيل", city: "شندي" },
  { state: "الشمالية", city: "مروي" },
  { state: "الخرطوم", city: "أم درمان" },
];

/** Atbara neighborhoods exactly as listed in doc section 1.3. The owner adds more from the dashboard ("إلخ"). */
export const ATBARA_STATE = "نهر النيل";
export const ATBARA_CITY = "عطبرة";
export const ATBARA_NEIGHBORHOODS = [
  "السيالة", "الموردة", "الدرجة", "المطار", "حي العرب", "أم بكول", "الامتداد", "الداخلة",
];

/**
 * PLACEHOLDER fees in SDG and delivery estimates. The doc does not give prices.
 * The owner must set real values before launch.
 */
export const PLACEHOLDER_FEES = { zoneA: 2000, zoneB: 10000 };
