/** Turns the engine's reasons into sentences. */
import { dayFromIso, type Cycle, type ExpectedOnah, type FixedPattern, type OnahKind, type OnahPart, type Reason } from '../../engine/src/index.ts';
import type { Lang, StoredCycle } from '../core/model.ts';
import { civilDateText, hebrewDayText, hebrewOfDay, weekdayText } from '../i18n/dates.ts';
import { currentLang, fill, plural, texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';
import { common } from '../i18n/strings/common.ts';
import { explainStrings } from '../i18n/strings/explain.ts';

export const kindName = (kind: OnahKind, lang: Lang = currentLang()): string => texts(common, lang)[kind];

export const partName = (part: OnahPart, lang: Lang = currentLang()): string =>
  texts(common, lang)[part === 'night' ? 'nightOnah' : 'dayOnah'];

/** When a sighting began, or that the hour is not known. */
export const cycleTime = (c: Pick<StoredCycle, 'time' | 'partOnly'>, lang: Lang = currentLang()): string =>
  (c.partOnly ? texts(calendarStrings, lang).timeUnknown : c.time);

/** The sign that stands for a kind of onah next to its colour. */
export function kindLetter(kind: OnahKind | 'orZarua' | 'custom' | 'note', lang: Lang = currentLang()): string {
  const c = texts(common, lang);
  const letters = {
    onahBeinonit: c.letterOnahBeinonit, dayOfMonth: c.letterDayOfMonth, interval: c.letterInterval, fixed: c.letterFixed,
    orZarua: c.letterOrZarua, custom: c.letterCustom, note: c.letterNote,
  };
  return letters[kind];
}

export function patternText(p: FixedPattern, lang: Lang = currentLang()): string {
  const t = texts(explainStrings, lang);
  const c = texts(common, lang);
  const part = partName(p.part, lang);
  switch (p.kind) {
    case 'fixedInterval':
      return fill(t.patternInterval, { days: plural(c.daysCount, p.intervalDays!, lang), part });
    case 'fixedHebrewDate':
      return fill(t.patternDate, { day: hebrewDayText(p.hebrewDay!, lang), part });
    case 'fixedWeekday':
      return fill(t.patternWeekday, {
        weekday: weekdayText(p.weekday! + 3, lang), weeks: plural(c.weeksCount, p.weeks!, lang), part,
      });
    case 'everyFewMonths':
      return fill(t.patternMonths, { day: hebrewDayText(p.hebrewDay!, lang), months: plural(c.monthsCount, p.months!, lang), part });
  }
}

/** The date of a sighting as she wrote it, with "evening" where the Hebrew date has already moved on. */
export function sightingDateText({ sighting, day }: Cycle, lang: Lang = currentLang()): string {
  const written = dayFromIso(sighting.date);
  const date = civilDateText(written, lang);
  return `${written < day ? fill(texts(explainStrings, lang).evening, { date }) : date} (${hebrewOfDay(day, lang, false)})`;
}

function sightingDate(cycles: readonly Cycle[], id: string, lang: Lang): string {
  const c = cycles.find((x) => x.sighting.id === id);
  return c ? sightingDateText(c, lang) : '';
}

function hefsekDate(cycles: readonly Cycle[], id: string, lang: Lang): string {
  const c = cycles.find((x) => x.hefsek?.id === id);
  return c?.hefsekDay === undefined ? '' : civilDateText(c.hefsekDay, lang);
}

function reasonText(r: Reason, cycles: readonly Cycle[], lang: Lang): string {
  const t = texts(explainStrings, lang);
  const c = texts(common, lang);
  switch (r.rule) {
    case 'onahBeinonit':
      return `${fill(t.beinonit, { n: r.dayNumber, date: sightingDate(cycles, r.sightingId, lang) })} ${r.fullDay ? t.beinonitFull : t.beinonitHalf}`;
    case 'dayOfMonth': {
      const out = [fill(t.month, { day: hebrewDayText(r.hebrewDay, lang), date: sightingDate(cycles, r.sightingId, lang) })];
      if (r.monthsCarried > 0) out.push(fill(t.monthCarried, { months: plural(c.monthsCount, r.monthsCarried, lang) }));
      if (r.movedFrom30) out.push(t.monthFrom30);
      return out.join(' ');
    }
    case 'intervalDays': {
      const main = fill(t.interval, {
        days: plural(c.daysCount, r.days, lang),
        from: sightingDate(cycles, r.fromId, lang),
        to: sightingDate(cycles, r.toId, lang),
        counted: sightingDate(cycles, r.countedFromId, lang),
      });
      return r.previous ? `${main} ${t.intervalPrevious}` : main;
    }
    case 'intervalOnot': {
      const main = fill(t.intervalOnot, {
        onot: plural(c.onotCount, r.onot, lang),
        to: sightingDate(cycles, r.toId, lang),
        counted: hefsekDate(cycles, r.countedFromHefsekId, lang),
      });
      return r.previous ? `${main} ${t.intervalPrevious}` : main;
    }
    case 'fixed':
      return fill(t.fixed, { pattern: patternText(r.pattern, lang) });
  }
}

/** Why an onah is shown: one sentence or more per cause. */
export function explainOnah(o: ExpectedOnah, cycles: readonly Cycle[], lang: Lang = currentLang()): string[] {
  const out = o.reasons.map((r) => reasonText(r, cycles, lang));
  if (o.orZarua) out.unshift(fill(texts(explainStrings, lang).orZarua, { kind: kindName(o.kind, lang) }));
  return out;
}
