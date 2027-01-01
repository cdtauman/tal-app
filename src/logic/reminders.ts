/** Which reminders to show and when: a pure function of the data, the calculation and the time. */
import {
  dayFromIso, instantFromLocal, isoFromDay, localMoment, minutesFromTime, NoSunTimesError, onahDay, onahIndex, onahPart, onahTimes,
  sunset, timeFromMinutes, type EngineResult, type ExpectedOnah, type GeoLocation, type OnahIndex,
} from '../../engine/src/index.ts';
import type { AppData, DiscreetTerm, Lang, ReminderSettings, ReminderSlot, ReminderTime } from '../core/model.ts';
import { civilDateText, dayBrief, momentBrief, timeText, weekdayText } from '../i18n/dates.ts';
import { fill, texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';
import { common } from '../i18n/strings/common.ts';
import { reminderTexts } from '../i18n/strings/reminders.ts';
import type { ScheduledReminder } from '../platform/platform.ts';
import { holidayPlace } from './calendar.ts';
import { kindName, partName } from './explain.ts';
import { onImmersionNight } from './immersionNotes.ts';
import { eveOf } from './restDays.ts';

export type ReminderKind = 'hefsek' | 'check' | 'immersion' | 'onah' | 'ovulation' | 'health' | 'preparation';

export interface PlannedReminder extends ScheduledReminder {
  kind: ReminderKind;
}

export const PLAN_DAYS = 60;
export const PLAN_ITEMS = 60;

/** OPEN QUESTION for the owner: the source does not show which hours its "morning" and "noon" mean. */
export const PREPARATION_TIMES: Record<ReminderSettings['preparation']['at'], string> = { morning: '08:00', noon: '13:00' };
/** OPEN QUESTION for the owner: what the source's health reminder says, and when, is unknown. This is a placeholder. */
export const HEALTH_DAYS_AFTER_IMMERSION = 7;

const HEFSEK_REPEAT_DAYS = 7;
const CLEAN_DAYS = 7;
const HOUR = 3_600_000;
/** A time chosen too late for its purpose is moved to this long before the deadline. */
const LAST_CALL = HOUR;

const DEFAULT_WORDS = {
  hefsek: 'wordHefsek', check: 'wordCheck', cleanDay: 'wordCleanDay', immersion: 'wordImmersion', onah: 'wordOnah',
  ovulation: 'wordOvulation', health: 'wordHealth', preparation: 'wordPreparation',
} as const satisfies Record<DiscreetTerm, keyof (typeof reminderTexts)['he']>;

export const DISCREET_TERMS = Object.keys(DEFAULT_WORDS) as DiscreetTerm[];

export const defaultWord = (term: DiscreetTerm, lang: Lang): string => texts(reminderTexts, lang)[DEFAULT_WORDS[term]];

export const reminderLanguage = (data: Pick<AppData, 'settings'>): Lang =>
  data.settings.reminders.language ?? data.settings.language;

/** How many kinds of reminder are turned on. */
export const remindersOn = (r: ReminderSettings): number =>
  [r.hefsek, r.checks, r.immersion, r.onot, r.ovulation, r.health, r.preparation.on && r.preparation.days.length > 0].filter(Boolean).length;

/** A stable positive 32-bit number for a reminder; 1 is taken by the test reminder. */
function idOf(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return ((h >>> 0) % 0x7ffffff0) + 2;
}

/** The instant a chosen time falls on, on a civil date in a place. */
export function timeOn(day: number, time: ReminderTime, place: GeoLocation): number {
  return time.mode === 'clock'
    ? instantFromLocal(day, minutesFromTime(time.time), place.tz)
    : sunset(day, place).instant - time.hours * HOUR;
}

interface Message {
  title: string;
  body: string;
}

class Planner {
  readonly out: PlannedReminder[] = [];
  private readonly ids = new Set<number>();
  private readonly data: Readonly<AppData>;
  private readonly result: EngineResult;
  private readonly lang: Lang;
  /** Where she is now: the place in the settings. */
  private readonly here: GeoLocation;

  constructor(data: Readonly<AppData>, result: EngineResult) {
    this.data = data;
    this.result = result;
    this.lang = reminderLanguage(data);
    this.here = data.settings.location;
  }

  private get t() {
    return texts(reminderTexts, this.lang);
  }
  private get r(): ReminderSettings {
    return this.data.settings.reminders;
  }
  private word(term: DiscreetTerm): string {
    return this.r.discreetWords[term]?.trim() || defaultWord(term, this.lang);
  }
  private message(term: DiscreetTerm, title: string, body: string, discreetBody: string): Message {
    return this.r.discreet ? { title: this.word(term), body: discreetBody } : { title, body };
  }

  /**
   * `day` is the civil day the reminder is about. One that would come on Shabbat or a festival comes before it instead,
   * and then says which day it means. `known` is the day on which the reason for it was recorded.
   */
  private add(kind: ReminderKind, key: string, day: number, at: number, write: (early: boolean) => Message, o: { deadline?: number; known?: number } = {}): void {
    let time = o.deadline !== undefined && at >= o.deadline ? o.deadline - LAST_CALL : at;
    const eve = eveOf(time, this.here, holidayPlace(this.data.settings));
    // What was recorded on the eve itself, usually towards evening, would be too late for midday.
    if (eve) time = o.known !== undefined && o.known >= eve.day ? eve.last : eve.noon;
    const early = eve !== null && localMoment(time, this.here.tz).day < day;
    // Two checks of one day that move to the same moment are one reminder.
    const id = this.idFor(early && kind === 'check' ? `${kind}|${day}|early` : `${kind}|${key}`);
    if (id === null) return;
    this.out.push({ id, kind, at: time, ...write(early) });
  }

  private readonly keys = new Set<string>();
  private idFor(key: string): number | null {
    if (this.keys.has(key)) return null;
    this.keys.add(key);
    let id = idOf(key);
    while (this.ids.has(id)) id++;
    this.ids.add(id);
    return id;
  }

  /** The day a reminder that came early is about. */
  private dayName(day: number): string {
    return `${weekdayText(day, this.lang)}, ${civilDateText(day, this.lang)}.`;
  }

  private at(day: number, slot: ReminderSlot, place = this.here): number {
    return timeOn(day, this.r.times[slot], place);
  }

  private sunset(day: number): { instant: number; text: string } {
    const s = sunset(day, this.here);
    return { instant: s.instant, text: timeFromMinutes(s.minutes) };
  }

  hefsek(): void {
    const { next } = this.result;
    if (!this.r.hefsek || next.action !== 'hefsek' || this.data.settings.minhagPending) return;
    const title = texts(common, this.lang).hefsek;
    for (let i = 0; i < (this.r.hefsekUntilRecorded ? HEFSEK_REPEAT_DAYS : 1); i++) {
      const day = next.earliestDay + i;
      const end = this.sunset(day);
      this.add('hefsek', String(day), day, this.at(day, 'hefsek'), (early) => (early
        ? this.message('hefsek', title, `${this.dayName(day)} ${fill(this.t.hefsekBodyEarly, { sunset: end.text })}`, this.dayName(day))
        : this.message('hefsek', title, fill(this.t.hefsekBody, { sunset: end.text }), fill(this.t.until, { sunset: end.text }))
      ), { deadline: end.instant });
    }
  }

  /** The seven days after the hefsek day: checks that were not marked as done, and the personal preparation. */
  cleanDays(): void {
    const hefsek = this.result.cycles[this.result.cycles.length - 1]?.hefsekDay;
    if (hefsek === undefined) return;
    const { checks, checksAfternoon, preparation } = this.r;
    const done = new Set(this.data.checks.map((c) => `${c.date}|${c.time}`));
    for (let n = 1; n <= CLEAN_DAYS; n++) {
      const day = hefsek + n;
      const title = fill(this.t.checkTitle, { n });
      const discreet = `${this.word('cleanDay')} ${n}.`;
      if (checks && !done.has(`${isoFromDay(day)}|morning`)) {
        this.add('check', `${day}|morning`, day, this.at(day, 'checksMorning'), (early) => (early
          ? this.message('check', title, this.dayName(day), `${discreet} ${this.dayName(day)}`)
          : this.message('check', title, this.t.checkMorning, discreet)), { known: hefsek });
      }
      if (checks && checksAfternoon && !done.has(`${isoFromDay(day)}|afternoon`)) {
        const end = this.sunset(day);
        this.add('check', `${day}|afternoon`, day, this.at(day, 'checksAfternoon'), (early) => (early
          ? this.message('check', title, this.dayName(day), `${discreet} ${this.dayName(day)}`)
          : this.message('check', title, fill(this.t.checkAfternoon, { sunset: end.text }),
            `${discreet} ${fill(this.t.until, { sunset: end.text })}`)), { deadline: end.instant, known: hefsek });
      }
      if (preparation.on && preparation.days.includes(n)) {
        const time = timeOn(day, { mode: 'clock', time: PREPARATION_TIMES[preparation.at] }, this.here);
        this.add('preparation', String(day), day, time, (early) => {
          const about = early ? ` ${this.dayName(day)}` : '';
          return this.message('preparation', preparation.name.trim() || this.t.preparationTitle,
            fill(this.t.cleanDay, { n }) + about, discreet + about);
        }, { known: hefsek });
      }
    }
  }

  /** On one night with a separation she added. Whether the immersion is put off is for a rabbi, and a discreet text only sends her to the app. */
  private withRabbi(both: boolean, text: string): string {
    return both ? `${text} ${this.t.separationToo}` : text;
  }
  private withApp(both: boolean, text: string): string {
    return both ? `${text} ${this.t.openApp}` : text;
  }

  immersion(): void {
    const evening = this.result.immersion?.eveningDay;
    if (evening === undefined) return;
    if (this.r.immersion) {
      const date = civilDateText(evening, this.lang);
      const both = onImmersionNight(this.data.customOnot, this.result).length > 0;
      this.add('immersion', String(evening), evening, this.at(evening, 'immersion'), (early) => (early
        ? this.message('immersion', this.t.immersionTitle, this.withRabbi(both, fill(this.t.immersionBodyEarly, { day: weekdayText(evening, this.lang), date })), this.withApp(both, this.dayName(evening)))
        : this.message('immersion', this.t.immersionTitle, this.withRabbi(both, fill(this.t.immersionBody, { date })), this.withApp(both, `${date}.`))));
    }
    if (this.r.health) {
      const day = evening + HEALTH_DAYS_AFTER_IMMERSION;
      this.add('health', String(day), day, this.at(day, 'health'), () => this.message(
        'health', this.t.healthTitle, this.t.healthBody, `${civilDateText(day, this.lang)}.`));
    }
  }

  /**
   * Always announced on the civil day before the halachic day of the onah:
   * a night onah begins at sunset of that very day, a day onah at sunrise after it.
   */
  private onah(key: string, first: OnahIndex, o: Pick<ExpectedOnah, 'from' | 'to'>, title: string, part: string, place: GeoLocation): void {
    // After travelling, these hours are not the ones on her phone, so the place they belong to is named.
    const clock = place.tz === this.here.tz ? '' : ` (${place.name})`;
    const c = texts(calendarStrings, this.lang);
    const span = (o.from.day === o.to.day
      ? fill(c.spanDay, { date: dayBrief(o.from.day, this.lang), from: timeText(o.from), to: timeText(o.to) })
      : fill(c.spanDays, { from: momentBrief(o.from, this.lang), to: momentBrief(o.to, this.lang) })) + clock;
    const slot = onahPart(first) === 'night' ? 'onahFromSunset' : 'onahFromSunrise';
    // The text names the dates themselves, so it is right whenever it comes.
    const day = onahDay(first) - 1;
    this.add('onah', key, day, this.at(day, slot, place),
      () => this.message('onah', title, fill(this.t.onahBody, { part, span }), `${span}.`), { deadline: o.from.instant });
  }

  onot(): void {
    if (!this.r.onot) return;
    const { cycles, expected } = this.result;
    // Onot are calculated for the place of the last sighting, so their reminders follow its clock as well.
    const place = cycles[cycles.length - 1]?.sighting.location ?? this.here;
    const groups = new Map<string, ExpectedOnah[]>();
    for (const o of expected) {
      const key = `${o.first}|${o.last}`;
      groups.set(key, [...(groups.get(key) ?? []), o]);
    }
    for (const [key, group] of groups) {
      const { first, last } = group[0]!;
      const names = group.map((o) => {
        const kind = kindName(o.kind, this.lang);
        return o.orZarua ? fill(this.t.orZaruaOf, { kind }) : kind;
      });
      const part = first === last ? partName(onahPart(first), this.lang) : this.t.wholeDay;
      // What it is comes first; the kinds after it explain why.
      this.onah(key, first, group[0]!, `${texts(common, this.lang).separation}: ${[...new Set(names)].join(', ')}`, part, place);
    }
    for (const c of this.data.customOnot) {
      const day = dayFromIso(c.date);
      const title = c.name.trim() || texts(common, this.lang).custom;
      this.onah(`custom|${c.id}`, onahIndex(day, c.part), onahTimes(day, c.part, place), title, partName(c.part, this.lang), place);
    }
  }

  ovulation(): void {
    const day = this.result.ovulationDay;
    if (!this.r.ovulation || day === null) return;
    const date = civilDateText(day, this.lang);
    this.add('ovulation', String(day), day, this.at(day, 'ovulation'), (early) => this.message(
      'ovulation', texts(common, this.lang).ovulation, fill(early ? this.t.ovulationBodyEarly : this.t.ovulationBody, { date }), `${date}.`));
  }
}

export function planReminders(data: Readonly<AppData>, result: EngineResult, now: number): PlannedReminder[] {
  const planner = new Planner(data, result);
  // In manual mode nothing is calculated, so of these two only the separations she added herself are left.
  const parts = [() => planner.hefsek(), () => planner.cleanDays(), () => planner.immersion(), () => planner.onot(), () => planner.ovulation()];
  for (const part of parts) {
    try {
      part();
    } catch (e) {
      // A place without a sunset loses only the reminders that need one.
      if (!(e instanceof NoSunTimesError)) throw e;
    }
  }
  return planner.out
    .filter((r) => r.at > now && r.at <= now + PLAN_DAYS * 24 * HOUR)
    .sort((a, b) => a.at - b.at || a.id - b.id)
    .slice(0, PLAN_ITEMS);
}
