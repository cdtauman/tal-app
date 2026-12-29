/** Days marked on the calendar. Keys are translated by the interface. */
import { weekdayOfDay } from './civil.ts';
import {
  ADAR, ADAR_II, AV, CHESHVAN, dayFromHebrew, daysInMonth, ELUL, hebrewFromDay, isLeapYear, IYAR, KISLEV, NISAN,
  SHEVAT, SIVAN, TAMMUZ, TEVET, tishaBeavObserved, TISHREI,
} from './hebrew.ts';

export type HolidayKey =
  | 'roshHashana' | 'fastGedalia' | 'yomKippur' | 'sukkot' | 'cholHamoedSukkot' | 'hoshanaRabba'
  | 'sheminiAtzeret' | 'simchatTorah' | 'chanukah' | 'fastTevet' | 'tuBishvat' | 'fastEsther' | 'purim'
  | 'shushanPurim' | 'purimKatan' | 'pesach' | 'cholHamoedPesach' | 'seventhOfPesach' | 'lastOfPesach'
  | 'pesachSheni' | 'lagBaomer' | 'shavuot' | 'fastTammuz' | 'tishaBeav' | 'tuBeav' | 'erevPesach' | 'erevYomKippur'
  | 'roshChodesh';

export type HolidayPlace = 'israel' | 'diaspora' | 'both';

export interface Holiday {
  key: HolidayKey;
  /** Work is forbidden. */
  yomTov: boolean;
  /** Observed only outside Israel. */
  diasporaOnly: boolean;
}

/** A fast that falls on Shabbat is kept on Sunday. */
const postponedFast = (day: number): number => (weekdayOfDay(day) === 6 ? day + 1 : day);

function fastOfEsther(year: number): number {
  const month = isLeapYear(year) ? ADAR_II : ADAR;
  const day = dayFromHebrew(year, month, 13);
  return weekdayOfDay(day) === 6 ? day - 2 : day;
}

export function holidaysOn(dayNumber: number, place: HolidayPlace): Holiday[] {
  const { year, month, day } = hebrewFromDay(dayNumber);
  const out: Holiday[] = [];
  const add = (key: HolidayKey, yomTov = false, diasporaOnly = false): void => {
    if (!diasporaOnly || place !== 'israel') out.push({ key, yomTov, diasporaOnly });
  };
  const diaspora = place === 'diaspora';
  /** The second day of a festival is an intermediate day in Israel and a full festival day abroad. */
  const secondDay = (inIsrael: HolidayKey, abroad: HolidayKey): void => {
    if (!diaspora) add(inIsrael);
    add(abroad, true, true);
  };

  if (month !== TISHREI && day === 1) add('roshChodesh');
  if (day === 30) add('roshChodesh');

  switch (month) {
    case TISHREI:
      if (day <= 2) add('roshHashana', true);
      if (dayNumber === postponedFast(dayFromHebrew(year, TISHREI, 3))) add('fastGedalia');
      if (day === 9) add('erevYomKippur');
      if (day === 10) add('yomKippur', true);
      if (day === 15) add('sukkot', true);
      if (day === 16) secondDay('cholHamoedSukkot', 'sukkot');
      if (day >= 17 && day <= 20) add('cholHamoedSukkot');
      if (day === 21) add('hoshanaRabba');
      if (day === 22) {
        add('sheminiAtzeret', true);
        if (!diaspora) add('simchatTorah', true);
      }
      if (day === 23) add('simchatTorah', true, true);
      break;
    case KISLEV:
      if (day >= 25) add('chanukah');
      break;
    case TEVET: {
      const chanukahDaysInTevet = 8 - (daysInMonth(year, KISLEV) - 24);
      if (day <= chanukahDaysInTevet) add('chanukah');
      if (day === 10) add('fastTevet');
      break;
    }
    case SHEVAT:
      if (day === 15) add('tuBishvat');
      break;
    case ADAR:
    case ADAR_II: {
      const purimMonth = isLeapYear(year) ? ADAR_II : ADAR;
      if (month !== purimMonth) {
        if (day === 14) add('purimKatan');
        break;
      }
      if (dayNumber === fastOfEsther(year)) add('fastEsther');
      if (day === 14) add('purim');
      if (day === 15) add('shushanPurim');
      break;
    }
    case NISAN:
      if (day === 14) add('erevPesach');
      if (day === 15) add('pesach', true);
      if (day === 16) secondDay('cholHamoedPesach', 'pesach');
      if (day >= 17 && day <= 20) add('cholHamoedPesach');
      if (day === 21) add('seventhOfPesach', true);
      if (day === 22) add('lastOfPesach', true, true);
      break;
    case IYAR:
      if (day === 14) add('pesachSheni');
      if (day === 18) add('lagBaomer');
      break;
    case SIVAN:
      if (day === 6) add('shavuot', true);
      if (day === 7) add('shavuot', true, true);
      break;
    case TAMMUZ:
      if (dayNumber === postponedFast(dayFromHebrew(year, TAMMUZ, 17))) add('fastTammuz');
      break;
    case AV:
      if (dayNumber === tishaBeavObserved(year)) add('tishaBeav');
      if (day === 15) add('tuBeav');
      break;
    case CHESHVAN:
    case ELUL:
      break;
  }
  return out;
}
