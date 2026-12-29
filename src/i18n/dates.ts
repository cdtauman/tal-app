/** Dates in words: civil and Hebrew, in the interface language. */
import {
  dayFromIso, hebrewFromDay, isLeapYear, timeFromMinutes, weekdayOfDay, type HebrewDate, type LocalMoment,
} from '../../engine/src/index.ts';
import type { Lang } from '../core/model.ts';
import { currentLang, languageInfo } from './index.ts';

const MONTHS: Record<Lang, readonly string[]> = {
  he: ['ניסן', 'אייר', 'סיוון', 'תמוז', 'אב', 'אלול', 'תשרי', 'חשוון', 'כסלו', 'טבת', 'שבט', 'אדר', 'אדר ב׳', 'אדר א׳'],
  en: ['Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul', 'Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Adar II', 'Adar I'],
  fr: ['Nissan', 'Iyar', 'Sivan', 'Tamouz', 'Av', 'Eloul', 'Tichri', 'Hechvan', 'Kislev', 'Tevet', 'Chevat', 'Adar', 'Adar II', 'Adar I'],
  es: ['Nisán', 'Iyar', 'Siván', 'Tamuz', 'Av', 'Elul', 'Tishrei', 'Jeshván', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Adar II', 'Adar I'],
  ru: ['нисан', 'ияр', 'сиван', 'тамуз', 'ав', 'элул', 'тишрей', 'хешван', 'кислев', 'тевет', 'шват', 'адар', 'адар II', 'адар I'],
};

export function hebrewMonthName(year: number, month: number, lang: Lang = currentLang()): string {
  return MONTHS[lang][month === 12 && isLeapYear(year) ? 13 : month - 1]!;
}

const LETTERS: readonly [number, string][] = [
  [400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'],
  [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א'],
];

/** A number in Hebrew letters, without punctuation: 15 = טו, 787 = תשפז. */
export function hebrewLetters(n: number): string {
  let out = '';
  let rest = n;
  while (rest > 0) {
    if (rest === 15 || rest === 16) return out + (rest === 15 ? 'טו' : 'טז');
    const [value, letter] = LETTERS.find(([v]) => v <= rest)!;
    out += letter;
    rest -= value;
  }
  return out;
}

/** Letters with the customary geresh or gershayim: כ״ב, ה׳, תשפ״ז. */
export function hebrewNumeral(n: number): string {
  const s = hebrewLetters(n);
  return s.length === 1 ? `${s}׳` : `${s.slice(0, -1)}״${s.slice(-1)}`;
}

/** The day of a Hebrew month: letters in Hebrew, digits in other languages. */
export const hebrewDayText = (day: number, lang: Lang = currentLang()): string =>
  lang === 'he' ? hebrewNumeral(day) : String(day);

export function hebrewDateText(h: HebrewDate, lang: Lang = currentLang(), withYear = true): string {
  const month = hebrewMonthName(h.year, h.month, lang);
  if (lang === 'he') return `${hebrewNumeral(h.day)} ב${month}${withYear ? ` ${hebrewNumeral(h.year % 1000)}` : ''}`;
  return `${h.day} ${month}${withYear ? ` ${h.year}` : ''}`;
}

const formats = new Map<string, Intl.DateTimeFormat>();

function format(lang: Lang, key: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const id = `${lang}|${key}`;
  let f = formats.get(id);
  if (!f) {
    f = new Intl.DateTimeFormat(languageInfo(lang).locale, { timeZone: 'UTC', ...options });
    formats.set(id, f);
  }
  return f;
}

const at = (day: number): number => day * 86_400_000;
/** Without the Russian "г." after the year, whose full stop doubles at the end of a sentence. */
const bare = (date: string): string => date.replace(/\s*г\.$/u, '');

/** 5 בספטמבר 2026 */
export const civilDateText = (day: number, lang: Lang = currentLang()): string =>
  bare(format(lang, 'long', { day: 'numeric', month: 'long', year: 'numeric' }).format(at(day)));
/** 5 בספטמבר */
export const civilDateNoYear = (day: number, lang: Lang = currentLang()): string =>
  format(lang, 'noYear', { day: 'numeric', month: 'long' }).format(at(day));
/** 5.9.2026, by the habits of the language. */
export const civilDateShort = (day: number, lang: Lang = currentLang()): string =>
  format(lang, 'short', { day: 'numeric', month: 'numeric', year: 'numeric' }).format(at(day));
export const civilMonthText = (year: number, month: number, lang: Lang = currentLang()): string =>
  bare(format(lang, 'month', { month: 'long', year: 'numeric' }).format(Date.UTC(year, month - 1, 1)));
/** יום שלישי */
export const weekdayText = (day: number, lang: Lang = currentLang()): string =>
  format(lang, 'weekday', { weekday: 'long' }).format(at(day));
export const weekdayShort = (weekday: number, lang: Lang = currentLang()): string =>
  format(lang, 'weekdayShort', { weekday: lang === 'he' ? 'narrow' : 'short' }).format(at(weekday + 3));

export const hebrewOfDay = (day: number, lang: Lang = currentLang(), withYear = true): string =>
  hebrewDateText(hebrewFromDay(day), lang, withYear);

export const isoText = (iso: string, lang: Lang = currentLang()): string => civilDateText(dayFromIso(iso), lang);

/** 5.9.2026, 19:03 */
export const momentText = (m: LocalMoment, lang: Lang = currentLang()): string =>
  `${civilDateShort(m.day, lang)}, ${timeFromMinutes(m.minutes)}`;

export const timeText = (m: LocalMoment): string => timeFromMinutes(m.minutes);

/** יום שישי 5.9.2026, 19:03 */
export const momentLong = (m: LocalMoment, lang: Lang = currentLang()): string =>
  `${weekdayText(m.day, lang)} ${momentText(m, lang)}`;

/** ו׳ 5.9, 19:03. Without the year, for lists of what is near. */
export const momentBrief = (m: LocalMoment, lang: Lang = currentLang()): string => `${dayBrief(m.day, lang)}, ${timeText(m)}`;
/** ו׳ 5.9 */
export const dayBrief = (day: number, lang: Lang = currentLang()): string =>
  `${weekdayShort(weekdayOfDay(day), lang)} ${format(lang, 'brief', { day: 'numeric', month: 'numeric' }).format(at(day))}`;

/** A date by the calendar the user chose to see. */
export const dateBy = (day: number, calendar: 'civil' | 'hebrew', lang: Lang = currentLang()): string =>
  calendar === 'hebrew' ? hebrewOfDay(day, lang) : civilDateText(day, lang);
