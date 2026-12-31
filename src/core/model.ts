/** Everything the app keeps. It lives only on the device, encrypted (see vault.ts). */
import type {
  EngineEvent, GeoLocation, MinhagId, MinhagSettings, PatternAnswer, QuestionKind, OnahPart,
} from '../../engine/src/index.ts';

export type Lang = 'he' | 'en' | 'fr' | 'es' | 'ru';

export interface StoredDecision {
  id: string;
  question: QuestionKind;
  /** Engine pattern key. */
  pattern: string;
  answer: PatternAnswer;
}

export interface StoredHefsek {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Recorded before the customary day, after the warning was confirmed. */
  early?: boolean;
}

/** A part of the civil day, for a sighting whose hour is not known. */
export type PartOfDay = 'beforeSunrise' | 'day' | 'afterSunset';

/** One sighting and everything that follows it until the next one. */
export interface StoredCycle {
  id: string;
  date: string;
  /** HH:MM on the wall clock at `location`. */
  time: string;
  /** Set when the hour is not known. `time` is then only the beginning of that part, and is never shown. */
  partOnly?: PartOfDay;
  location: GeoLocation;
  birth?: boolean;
  note?: string;
  hefsek?: StoredHefsek;
  decisions: StoredDecision[];
}

export interface Note {
  id: string;
  date: string;
  text: string;
}

export interface CustomOnah {
  id: string;
  /** Civil date of the daytime; a night onah starts at sunset of the day before. */
  date: string;
  part: OnahPart;
  name: string;
}

/** Checks during the seven clean days, kept per hefsek. */
export interface CheckMark {
  id: string;
  date: string;
  time: 'morning' | 'afternoon';
}

/** Something to ask about. The app records it and never rules on it. */
export interface Observation {
  id: string;
  date: string;
  time?: string;
  type: 'stain' | 'unclearCheck' | 'question';
  text: string;
  answered: boolean;
  answer?: string;
}

export type ReminderTime =
  | { mode: 'clock'; time: string }
  | { mode: 'beforeSunset'; hours: number };

export type ReminderSlot =
  | 'hefsek' | 'checksMorning' | 'checksAfternoon' | 'immersion' | 'onahFromSunset' | 'onahFromSunrise' | 'ovulation'
  | 'health';

export interface ReminderSettings {
  hefsek: boolean;
  /** Repeat daily until a hefsek is recorded, for up to a week. */
  hefsekUntilRecorded: boolean;
  checks: boolean;
  checksAfternoon: boolean;
  immersion: boolean;
  onot: boolean;
  ovulation: boolean;
  health: boolean;
  /** Neutral wording instead of the real terms. On by default. */
  discreet: boolean;
  /** Replacement wording chosen by the user, by term key; missing keys use the default wording. */
  discreetWords: Partial<Record<DiscreetTerm, string>>;
  times: Record<ReminderSlot, ReminderTime>;
  preparation: { on: boolean; name: string; days: number[]; at: 'morning' | 'noon' };
  /** null: same as the interface. */
  language: Lang | null;
}

export type DiscreetTerm =
  | 'check' | 'immersion' | 'onah' | 'cleanDay' | 'ovulation' | 'hefsek' | 'health' | 'preparation';

export interface Contact {
  id: string;
  name: string;
  email: string;
  role: 'rabbi' | 'counselor' | 'partner' | 'other';
}

/** An entry the user added to the directory. */
export interface ResourceEntry {
  id: string;
  category: string;
  name: string;
  description: string;
  contact: string;
  phones: string[];
  website: string;
}

export type MinhagChoice = MinhagId | 'custom';

export interface Settings {
  language: Lang;
  minhag: MinhagChoice;
  /** The values in force, whatever the custom they came from. */
  rules: MinhagSettings;
  /** No custom was chosen yet: `rules` is a placeholder and nothing that depends on it is shown. Manual mode is on. */
  minhagPending: boolean;
  calendar: 'civil' | 'hebrew';
  manualMode: boolean;
  location: GeoLocation;
  recentLocations: GeoLocation[];
  holidays: 'auto' | 'israel' | 'diaspora' | 'both';
  reminders: ReminderSettings;
  theme: 'auto' | 'light' | 'dark';
  textSize: 1 | 1.15 | 1.3 | 1.5;
  /** One tap on a day records the next step at once, without the day sheet. */
  quickRecord: boolean;
  /** Lock again after this many minutes in the background; 0 = at once. */
  lockAfterMinutes: 0 | 1 | 5 | 15;
  hideInRecents: boolean;
}

export interface AppData {
  version: 1;
  /** Oldest first. */
  cycles: StoredCycle[];
  notes: Note[];
  customOnot: CustomOnah[];
  checks: CheckMark[];
  observations: Observation[];
  /** Ids of finished items in the preparation list. */
  checklistDone: string[];
  contacts: Contact[];
  resources: ResourceEntry[];
  settings: Settings;
  /** The first-run notice was read. */
  welcomed: boolean;
}

export const DEFAULT_LOCATION: GeoLocation = { name: 'ירושלים', lat: 31.778, lon: 35.235, tz: 'Asia/Jerusalem' };

export const DEFAULT_REMINDER_TIMES: Record<ReminderSlot, ReminderTime> = {
  hefsek: { mode: 'beforeSunset', hours: 2 },
  checksMorning: { mode: 'clock', time: '08:00' },
  checksAfternoon: { mode: 'beforeSunset', hours: 2 },
  // Midday, so that there is still time to prepare.
  immersion: { mode: 'clock', time: '12:00' },
  onahFromSunset: { mode: 'clock', time: '11:00' },
  onahFromSunrise: { mode: 'clock', time: '20:00' },
  ovulation: { mode: 'clock', time: '20:00' },
  health: { mode: 'clock', time: '20:00' },
};

/** `rules` is null until a custom is chosen on the first run; the app never picks one for the user. */
export function emptyData(language: Lang, rules: MinhagSettings): AppData {
  return {
    version: 1,
    cycles: [],
    notes: [],
    customOnot: [],
    checks: [],
    observations: [],
    checklistDone: [],
    contacts: [],
    resources: [],
    settings: {
      language,
      minhag: 'custom',
      rules,
      minhagPending: false,
      calendar: 'civil',
      manualMode: false,
      location: DEFAULT_LOCATION,
      recentLocations: [],
      holidays: 'auto',
      reminders: {
        hefsek: false,
        hefsekUntilRecorded: false,
        checks: false,
        checksAfternoon: false,
        immersion: false,
        onot: false,
        ovulation: false,
        health: false,
        discreet: true,
        discreetWords: {},
        times: structuredClone(DEFAULT_REMINDER_TIMES),
        preparation: { on: false, name: '', days: [], at: 'morning' },
        language: null,
      },
      theme: 'auto',
      textSize: 1,
      quickRecord: false,
      lockAfterMinutes: 1,
      hideInRecents: true,
    },
    welcomed: false,
  };
}

let counter = 0;
export function newId(): string {
  counter = (counter + 1) % 1296;
  return Date.now().toString(36) + counter.toString(36).padStart(2, '0');
}

/** Engine input for a stored history. Answers follow their sighting; the engine drops any that no longer apply. */
export function toEvents(cycles: readonly StoredCycle[]): EngineEvent[] {
  const out: EngineEvent[] = [];
  for (const c of cycles) {
    out.push({
      type: 'sighting', id: c.id, date: c.date, time: c.time, location: c.location,
      ...(c.birth ? { birthOrMiscarriageSincePrevious: true } : {}),
    });
    for (const d of c.decisions) out.push({ type: 'patternDecision', ...d });
    if (c.hefsek) {
      out.push({
        type: 'hefsek', id: c.hefsek.id, date: c.hefsek.date,
        ...(c.hefsek.early ? { earlyOverrideConfirmed: true } : {}),
      });
    }
  }
  return out;
}
