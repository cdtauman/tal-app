/** When the night of immersion is a question for a rabbi. The app says so, and does not decide. */
import { dayFromIso, type EngineResult } from '../../engine/src/index.ts';
import type { AppData, CustomOnah, Lang } from '../core/model.ts';
import { civilDateText } from '../i18n/dates.ts';
import { currentLang, fill, texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';
import { common } from '../i18n/strings/common.ts';

/** The separations she added that are on the night of the immersion. A night onah is kept by the date of the day after it. */
export function onImmersionNight(onot: readonly CustomOnah[], result: EngineResult): CustomOnah[] {
  const evening = result.immersion?.eveningDay;
  return evening === undefined ? [] : onot.filter((o) => o.part === 'night' && dayFromIso(o.date) === evening + 1);
}

/** One sentence for each of them. */
export const sameNightTexts = (onot: readonly CustomOnah[], result: EngineResult, lang: Lang = currentLang()): string[] =>
  onImmersionNight(onot, result).map((o) => fill(texts(calendarStrings, lang).immersionWithCustom, {
    date: civilDateText(result.immersion!.eveningDay, lang), name: o.name.trim() || texts(common, lang).custom,
  }));

/** All there is to say now about the latest immersion; nothing once its night has passed. */
export function immersionNotes(data: Pick<AppData, 'customOnot'>, result: EngineResult, today: number, lang: Lang = currentLang()): string[] {
  if (result.immersionNeedsRabbi) return [texts(calendarStrings, lang).immersionAskWhy];
  return result.immersion && result.immersion.eveningDay >= today ? sameNightTexts(data.customOnot, result, lang) : [];
}
