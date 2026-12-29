/** Customs and their eight values in words. */
import {
  MINHAGIM, SETTING_OPTIONS, type Minhag, type MinhagGroup, type MinhagSettings, type SettingKey,
} from '../../../engine/src/index.ts';
import type { Lang, MinhagChoice } from '../../core/model.ts';
import { currentLang, texts } from '../../i18n/index.ts';
import { minhagStrings } from '../../i18n/strings/minhag.ts';

type Key = keyof (typeof minhagStrings)['he'];

export const SETTING_KEYS = Object.keys(SETTING_OPTIONS) as SettingKey[];

export const GROUPS: readonly { group: MinhagGroup; name: Key }[] = [
  { group: 'ashkenazi', name: 'groupAshkenazi' },
  { group: 'chabad', name: 'groupChabad' },
  { group: 'chassidic', name: 'groupChassidic' },
  { group: 'sephardi', name: 'groupSephardi' },
  { group: 'bukharian', name: 'groupBukharian' },
];

const NAMES: Record<SettingKey, Key> = {
  orZarua: 'orZarua', earliestHefsekDay: 'earliestHefsek', onahBeinonitDays: 'beinonitDays', onahBeinonitLength: 'beinonitLength',
  day30InShortMonth: 'day30', carryDayOfMonth: 'carry', shortUprootsLong: 'short', intervalCount: 'count',
};

const VALUES: { [K in SettingKey]: (value: MinhagSettings[K]) => Key } = {
  orZarua: (v) =>
    ({ none: 'orZaruaNone', lastCycleOnly: 'orZaruaLast', includingCarriedIntervals: 'orZaruaAll', fixedVesetOnly: 'orZaruaFixed' } as const)[v],
  earliestHefsekDay: (v) => (v === 4 ? 'hefsekDay4' : 'hefsekDay5'),
  onahBeinonitDays: (v) => (v.length === 1 ? 'beinonit30' : 'beinonit3031'),
  onahBeinonitLength: (v) => (v === 'fullDay' ? 'lengthFull' : 'lengthSame'),
  day30InShortMonth: (v) => (v === 'notObserved' ? 'day30None' : 'day30First'),
  carryDayOfMonth: (v) => (v ? 'carryYes' : 'carryNo'),
  shortUprootsLong: (v) => ({ yes: 'shortYes', no: 'shortNo', lastThreeIntervalsOnly: 'shortThree' } as const)[v],
  intervalCount: (v) => (v === 'daysInclusive' ? 'countDays' : 'countOnot'),
};

export const settingName = (key: SettingKey, lang: Lang = currentLang()): string => texts(minhagStrings, lang)[NAMES[key]];

export const settingValue = <K extends SettingKey>(key: K, value: MinhagSettings[K], lang: Lang = currentLang()): string =>
  texts(minhagStrings, lang)[VALUES[key](value)];

export const minhagName = (choice: MinhagChoice, lang: Lang = currentLang()): string =>
  texts(minhagStrings, lang)[choice === 'custom' ? 'customGroup' : choice];

/** The settings under choice: every value is present once a custom is picked; "by hand" may start empty. */
export interface MinhagDraft {
  minhag: MinhagChoice | null;
  rules: Partial<MinhagSettings>;
}

export const isComplete = (d: MinhagDraft): d is { minhag: MinhagChoice; rules: MinhagSettings } =>
  d.minhag !== null && SETTING_KEYS.every((k) => d.rules[k] !== undefined);

/** A custom always starts from its own fixed values, whatever was chosen before it. */
export const startOf = (m: Minhag): MinhagDraft => ({ minhag: m.id, rules: structuredClone(m.settings) });

export const customsIn = (group: MinhagGroup): Minhag[] => MINHAGIM.filter((m) => m.group === group);

export const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export const sameRules = (a: Partial<MinhagSettings>, b: Partial<MinhagSettings>): boolean =>
  SETTING_KEYS.every((k) => sameValue(a[k], b[k]));
