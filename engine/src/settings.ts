/** Custom parameters and the ready-made customs (2-כללי-חישוב.md, section 8). */
export type OrZarua = 'none' | 'lastCycleOnly' | 'includingCarriedIntervals' | 'fixedVesetOnly';

export interface MinhagSettings {
  orZarua: OrZarua;
  /** The sighting day is day 1; the hefsek may be recorded from this day on. */
  earliestHefsekDay: 4 | 5;
  onahBeinonitDays: readonly [30] | readonly [30, 31];
  onahBeinonitLength: 'fullDay' | 'sameOnahOnly';
  /** A sighting on the 30th, when the next Hebrew month has 29 days. */
  day30InShortMonth: 'notObserved' | 'firstOfFollowingMonth';
  /** A date that fell within the days of niddah moves on to the next month. */
  carryDayOfMonth: boolean;
  shortUprootsLong: 'yes' | 'no' | 'lastThreeIntervalsOnly';
  intervalCount: 'daysInclusive' | 'onotFromHefsek';
}

export type SettingKey = keyof MinhagSettings;

export type MinhagId =
  | 'willig' | 'nishmat' | 'rimon' | 'forst'
  | 'chabad1' | 'chabad2'
  | 'belz' | 'ger' | 'satmar' | 'skver' | 'vizhnitz'
  | 'ovadiaYosef' | 'eliyahu' | 'mikvehYisrael'
  | 'bukharian';

export type MinhagGroup = 'ashkenazi' | 'chabad' | 'chassidic' | 'sephardi' | 'bukharian';

export interface Minhag {
  id: MinhagId;
  group: MinhagGroup;
  /** Fixed starting values. Choices never inherit from the custom that was active before. */
  settings: MinhagSettings;
  /** What the user may still choose inside this custom, and the values offered. */
  choices: { [K in SettingKey]?: readonly MinhagSettings[K][] };
  /** Table values that were not confirmed: setting -> reason. */
  unconfirmed?: { [K in SettingKey]?: string };
}

const base: MinhagSettings = {
  orZarua: 'none',
  earliestHefsekDay: 5,
  onahBeinonitDays: [30],
  onahBeinonitLength: 'sameOnahOnly',
  day30InShortMonth: 'notObserved',
  carryDayOfMonth: false,
  shortUprootsLong: 'yes',
  intervalCount: 'daysInclusive',
};

const orZaruaChoice = ['none', 'lastCycleOnly'] as const;
const daysChoice: readonly MinhagSettings['onahBeinonitDays'][] = [[30], [30, 31]];

/**
 * The defaults of in-custom choices were not visible in the source, which inherits them from the previous custom.
 * For Nishmat and Rimon, that "on" means the last cycle only is a guess as well.
 */
const CHOICE_DEFAULT = 'ברירת המחדל של המתג לא ידועה: במקור היא נגררת מהמנהג הקודם';

export const MINHAGIM: readonly Minhag[] = [
  { id: 'willig', group: 'ashkenazi', settings: { ...base, day30InShortMonth: 'firstOfFollowingMonth' }, choices: {} },
  {
    id: 'nishmat',
    group: 'ashkenazi',
    settings: { ...base, day30InShortMonth: 'firstOfFollowingMonth' },
    choices: { orZarua: orZaruaChoice, onahBeinonitDays: daysChoice, shortUprootsLong: ['yes', 'no'] },
    unconfirmed: { orZarua: CHOICE_DEFAULT, onahBeinonitDays: CHOICE_DEFAULT, shortUprootsLong: CHOICE_DEFAULT },
  },
  {
    id: 'rimon',
    group: 'ashkenazi',
    settings: { ...base, day30InShortMonth: 'firstOfFollowingMonth' },
    choices: { orZarua: orZaruaChoice },
    unconfirmed: { orZarua: CHOICE_DEFAULT },
  },
  {
    id: 'forst',
    group: 'ashkenazi',
    settings: {
      ...base,
      orZarua: 'lastCycleOnly',
      onahBeinonitDays: [30, 31],
      day30InShortMonth: 'firstOfFollowingMonth',
      carryDayOfMonth: true,
      shortUprootsLong: 'no',
    },
    choices: { orZarua: orZaruaChoice, onahBeinonitDays: daysChoice },
    unconfirmed: {
      orZarua: CHOICE_DEFAULT,
      onahBeinonitDays: CHOICE_DEFAULT,
      day30InShortMonth: 'השערה: לא אומת מחדש אחרי החלפת מנהג',
    },
  },
  {
    id: 'chabad1',
    group: 'chabad',
    settings: { ...base, onahBeinonitLength: 'fullDay', shortUprootsLong: 'no', intervalCount: 'onotFromHefsek' },
    choices: {},
  },
  {
    id: 'chabad2',
    group: 'chabad',
    settings: {
      ...base,
      onahBeinonitLength: 'fullDay',
      carryDayOfMonth: true,
      shortUprootsLong: 'no',
      intervalCount: 'onotFromHefsek',
    },
    choices: {},
  },
  {
    id: 'belz',
    group: 'chassidic',
    settings: {
      ...base,
      orZarua: 'lastCycleOnly',
      onahBeinonitDays: [30, 31],
      onahBeinonitLength: 'fullDay',
      carryDayOfMonth: true,
      shortUprootsLong: 'no',
    },
    choices: {},
  },
  {
    id: 'ger',
    group: 'chassidic',
    settings: {
      ...base,
      orZarua: 'lastCycleOnly',
      onahBeinonitDays: [30, 31],
      onahBeinonitLength: 'fullDay',
      carryDayOfMonth: true,
      shortUprootsLong: 'lastThreeIntervalsOnly',
    },
    choices: {},
  },
  {
    id: 'satmar',
    group: 'chassidic',
    settings: {
      ...base,
      orZarua: 'includingCarriedIntervals',
      onahBeinonitDays: [30, 31],
      onahBeinonitLength: 'fullDay',
      day30InShortMonth: 'firstOfFollowingMonth',
      shortUprootsLong: 'lastThreeIntervalsOnly',
    },
    choices: {},
  },
  {
    id: 'skver',
    group: 'chassidic',
    settings: {
      ...base,
      orZarua: 'lastCycleOnly',
      onahBeinonitDays: [30, 31],
      onahBeinonitLength: 'fullDay',
      day30InShortMonth: 'firstOfFollowingMonth',
      carryDayOfMonth: true,
      shortUprootsLong: 'no',
    },
    choices: {},
  },
  {
    id: 'vizhnitz',
    group: 'chassidic',
    settings: {
      ...base,
      orZarua: 'lastCycleOnly',
      onahBeinonitDays: [30, 31],
      onahBeinonitLength: 'fullDay',
      shortUprootsLong: 'lastThreeIntervalsOnly',
    },
    choices: {},
  },
  {
    id: 'ovadiaYosef', group: 'sephardi', settings: { ...base }, choices: { earliestHefsekDay: [4, 5] },
    unconfirmed: { earliestHefsekDay: CHOICE_DEFAULT },
  },
  {
    id: 'eliyahu',
    group: 'sephardi',
    settings: { ...base, onahBeinonitLength: 'fullDay', day30InShortMonth: 'firstOfFollowingMonth' },
    choices: { orZarua: ['none', 'fixedVesetOnly'], onahBeinonitLength: ['sameOnahOnly', 'fullDay'] },
    unconfirmed: { orZarua: CHOICE_DEFAULT, onahBeinonitLength: CHOICE_DEFAULT },
  },
  { id: 'mikvehYisrael', group: 'sephardi', settings: { ...base }, choices: {} },
  { id: 'bukharian', group: 'bukharian', settings: { ...base, earliestHefsekDay: 4 }, choices: {} },
];

export function minhagById(id: MinhagId): Minhag {
  const found = MINHAGIM.find((m) => m.id === id);
  if (!found) throw new RangeError(`Unknown custom: ${id}`);
  return found;
}

/** Every value offered on the "custom" screen, per parameter. */
export const SETTING_OPTIONS: { [K in SettingKey]: readonly MinhagSettings[K][] } = {
  orZarua: ['none', 'lastCycleOnly', 'includingCarriedIntervals', 'fixedVesetOnly'],
  earliestHefsekDay: [4, 5],
  onahBeinonitDays: daysChoice,
  onahBeinonitLength: ['sameOnahOnly', 'fullDay'],
  day30InShortMonth: ['notObserved', 'firstOfFollowingMonth'],
  carryDayOfMonth: [false, true],
  shortUprootsLong: ['yes', 'no', 'lastThreeIntervalsOnly'],
  intervalCount: ['daysInclusive', 'onotFromHefsek'],
};
