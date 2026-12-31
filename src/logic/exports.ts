/**
 * Texts and files made from the records. Everything here only builds a string; showing it, confirming it and
 * handing it to another app is done by the screens.
 */
import {
  dayFromIso, isoFromDay, NoSunTimesError, onahDay, onahPart, POLICY, type EngineResult, type ExpectedOnah, type GeoLocation, type LocalMoment,
} from '../../engine/src/index.ts';
import { newId, type AppData, type Lang, type PartOfDay, type StoredCycle } from '../core/model.ts';
import { civilDateShort, civilDateText, dayBrief, hebrewOfDay, momentBrief, momentLong, timeText, weekdayText } from '../i18n/dates.ts';
import { fill, languageInfo, texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';
import { common } from '../i18n/strings/common.ts';
import { exportStrings } from '../i18n/strings/exports.ts';
import { minhagStrings } from '../i18n/strings/minhag.ts';
import { policyText } from '../i18n/strings/policy.ts';
import { minhagName, SETTING_KEYS, settingName, settingValue } from '../screens/settings/minhagText.ts';
import { isOver, separations, startOfPart } from './calendar.ts';
import { cycleTime, explainOnah, kindName, partName, patternText } from './explain.ts';
import { defaultWord } from './reminders.ts';

/** Civil days, both included. */
export interface DayRange {
  from: number;
  to: number;
}

type Data = Readonly<AppData>;

const inRange = (iso: string, r: DayRange): boolean => dayFromIso(iso) >= r.from && dayFromIso(iso) <= r.to;

/** The whole recorded history, or today alone when nothing is recorded. */
export function fullRange(data: Data, today: number): DayRange {
  const days = data.cycles.map((c) => dayFromIso(c.date));
  return days.length === 0 ? { from: today, to: today } : { from: Math.min(...days), to: Math.max(...days) };
}

interface Row {
  birth: boolean;
  date: string;
  weekday: string;
  hebrew: string;
  time: string;
  part: string;
  place: string;
  interval: string;
  hefsek: string;
  note: string;
}

/** Newest first, as on the screen. Notes are left out unless they were asked for. */
function rows(data: Data, result: EngineResult, range: DayRange, notes: boolean, lang: Lang): Row[] {
  return result.cycles.flatMap((c) => {
    const stored = data.cycles.find((x) => x.id === c.sighting.id);
    if (!stored || !inRange(stored.date, range)) return [];
    const civil = dayFromIso(stored.date);
    return [{
      birth: stored.birth === true,
      date: civilDateShort(civil, lang),
      weekday: weekdayText(civil, lang),
      hebrew: hebrewOfDay(onahDay(c.onah), lang),
      time: cycleTime(stored, lang),
      part: partName(onahPart(c.onah), lang),
      place: stored.location.name,
      interval: c.intervalDays === undefined ? '' : String(c.intervalDays),
      hefsek: c.hefsekDay === undefined ? '' : civilDateShort(c.hefsekDay, lang),
      note: notes ? stored.note ?? '' : '',
    }];
  }).reverse();
}

/** From when to when. The date is written once when both ends are on the same day. */
function span({ from, to }: Pick<ExpectedOnah, 'from' | 'to'>, lang: Lang, brief = false): string {
  const t = texts(calendarStrings, lang);
  if (from.day === to.day) {
    const date = brief ? dayBrief(from.day, lang) : `${weekdayText(from.day, lang)} ${civilDateShort(from.day, lang)}`;
    return fill(t.spanDay, { date, from: timeText(from), to: timeText(to) });
  }
  const moment = brief ? momentBrief : momentLong;
  return fill(t.spanDays, { from: moment(from, lang), to: moment(to, lang) });
}
const onahName = (o: ExpectedOnah, lang: Lang): string => (o.orZarua ? texts(common, lang).orZarua : kindName(o.kind, lang));

// --- One structure for a page, written either as text or as a printable page ----------------------------------

type Block =
  | { type: 'text'; text: string }
  | { type: 'facts'; facts: [string, string][] }
  | { type: 'list'; items: string[] }
  | { type: 'table'; head: string[]; rows: (string[] | { line: string })[] };

interface Doc {
  title: string;
  intro: string[];
  parts: { title: string | null; blocks: Block[] }[];
}

function sightingsTable(list: readonly Row[], notes: boolean, lang: Lang): Block {
  const t = texts(exportStrings, lang);
  const c = texts(common, lang);
  return {
    type: 'table',
    head: [t.colDate, t.colWeekday, t.colHebrew, c.time, `${c.day} / ${c.night}`, c.interval, c.hefsek, t.colPlace, ...(notes ? [c.note] : [])],
    rows: list.flatMap((r) => [
      [r.date, r.weekday, r.hebrew, r.time, r.part, r.interval, r.hefsek, r.place, ...(notes ? [r.note] : [])],
      ...(r.birth ? [{ line: c.birth }] : []),
    ]),
  };
}

export interface HistoryOptions {
  range: DayRange;
  /** Personal notes on sightings. */
  notes: boolean;
}

function historyDoc(data: Data, result: EngineResult, today: number, o: HistoryOptions, lang: Lang): Doc {
  const t = texts(exportStrings, lang);
  const list = rows(data, result, o.range, o.notes, lang);
  return {
    title: t.historyTitle,
    intro: [
      fill(t.created, { date: civilDateText(today, lang) }),
      fill(t.range, { from: civilDateText(o.range.from, lang), to: civilDateText(o.range.to, lang) }),
    ],
    parts: [{ title: null, blocks: [list.length ? sightingsTable(list, o.notes, lang) : { type: 'text', text: t.none }] }],
  };
}

const observationType = (type: Data['observations'][number]['type'], lang: Lang): string => {
  const t = texts(calendarStrings, lang);
  return { stain: t.obsStain, unclearCheck: t.obsCheck, question: t.obsQuestion }[type];
};

export interface SummaryOptions extends HistoryOptions {
  /** Open questions, stains and unclear checks. */
  questions: boolean;
}

/** One page for a rabbi: the custom, the sightings, what the app calculated and why, and what is still open. */
function summaryDoc(data: Data, result: EngineResult, today: number, o: SummaryOptions, lang: Lang): Doc {
  const t = texts(exportStrings, lang);
  const c = texts(common, lang);
  const { minhag, rules, minhagPending } = data.settings;
  const list = rows(data, result, o.range, o.notes, lang);
  const coming = result.expected.filter((x) => x.to.day >= today);
  const policies = [...new Set(coming.flatMap((x) => x.policies))].filter((k) => POLICY[k].confidence !== 'confirmed');
  const open = data.observations.filter((x) => !x.answered);
  const parts: Doc['parts'] = [
    {
      title: t.customTitle,
      blocks: [{
        type: 'facts',
        facts: minhagPending ? [[t.customName, texts(minhagStrings, lang).notChosen]] : [[t.customName, minhagName(minhag, lang)], ...SETTING_KEYS.map((k): [string, string] => [settingName(k, lang), settingValue(k, rules[k], lang)])],
      }],
    },
    { title: t.sightingsTitle, blocks: [list.length ? sightingsTable(list, o.notes, lang) : { type: 'text', text: t.none }] },
    {
      title: t.fixedTitle,
      blocks: [{ type: 'text', text: result.fixed ? patternText(result.fixed.pattern, lang) : t.noFixed }],
    },
    {
      title: t.expectedTitle,
      blocks: [
        { type: 'text', text: t.unchecked },
        coming.length === 0 ? { type: 'text', text: t.none } : {
          type: 'list',
          items: coming.map((x) => `${onahName(x, lang)}: ${span(x, lang)}. ${explainOnah(x, result.cycles, lang).join(' ')}`),
        },
      ],
    },
  ];
  if (policies.length > 0) parts.push({ title: t.openRules, blocks: [{ type: 'list', items: policies.map((k) => policyText(k, lang)) }] });
  if (o.questions && open.length > 0) {
    parts.push({
      title: t.questionsTitle,
      blocks: [{ type: 'list', items: open.map((x) => [civilDateText(dayFromIso(x.date), lang), x.time, observationType(x.type, lang), x.text].filter(Boolean).join(', ')) }],
    });
  }
  return {
    title: t.summaryTitle,
    intro: [fill(t.created, { date: civilDateText(today, lang) }), c.testNoticeShort],
    parts,
  };
}

/** Date, weekday, Hebrew date, time, day or night. */
const WHEN_COLUMNS = 5;

function asText(doc: Doc): string {
  const out = [doc.title, ...doc.intro, ''];
  for (const part of doc.parts) {
    if (part.title) out.push(part.title);
    for (const b of part.blocks) {
      if (b.type === 'text') out.push(b.text);
      if (b.type === 'facts') out.push(...b.facts.map(([k, v]) => `${k}: ${v}`));
      if (b.type === 'list') out.push(...b.items.map((x) => `- ${x}`));
      if (b.type === 'table') {
        for (const r of b.rows) {
          // When it was, as one would write it, and under it the rest by name.
          if (Array.isArray(r)) {
            const [date, weekday, hebrew, ...when] = r.slice(0, WHEN_COLUMNS);
            out.push(`- ${weekday}, ${date} (${hebrew}), ${when.join(', ')}`);
            out.push(`  ${r.slice(WHEN_COLUMNS).map((v, i) => (v ? `${b.head[i + WHEN_COLUMNS]}: ${v}` : '')).filter(Boolean).join('; ')}`);
          }
          else out.push(`--- ${r.line} ---`);
        }
      }
    }
    out.push('');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

const escape = (s: string): string =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

const PRINT_STYLE = `
@page { margin: 16mm 14mm; }
body { font-family: 'David Libre', 'David', 'Noto Serif Hebrew', serif; color: #17302f; font-size: 11pt; line-height: 1.45; margin: 0; }
@media screen { body { padding: 10px 12px; } table { display: block; overflow-x: auto; white-space: nowrap; } }
h1 { font-size: 19pt; margin: 0 0 2pt; } h2 { font-size: 13pt; margin: 14pt 0 4pt; }
.intro { color: #4c5d5c; margin: 0; } p { margin: 0 0 4pt; }
table { border-collapse: collapse; width: 100%; font-size: 9.5pt; } thead { display: table-header-group; }
th, td { border-bottom: 0.5pt solid #b9c2c1; padding: 3pt 4pt; text-align: start; vertical-align: top; }
th { border-bottom: 1pt solid #17302f; } tr { break-inside: avoid; } .line td { text-align: center; background: #efeae3; }
dl { display: grid; grid-template-columns: auto 1fr; gap: 1pt 10pt; margin: 0; } dt { font-weight: 700; } dd { margin: 0; }
ul { margin: 0; padding-inline-start: 14pt; } li { break-inside: avoid; margin-bottom: 3pt; }`;

function asHtml(doc: Doc, lang: Lang): string {
  const block = (b: Block): string => {
    switch (b.type) {
      case 'text': return `<p>${escape(b.text)}</p>`;
      case 'facts': return `<dl>${b.facts.map(([k, v]) => `<dt>${escape(k)}</dt><dd>${escape(v)}</dd>`).join('')}</dl>`;
      case 'list': return `<ul>${b.items.map((x) => `<li>${escape(x)}</li>`).join('')}</ul>`;
      case 'table': return `<table><thead><tr>${b.head.map((h) => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${b.rows
        .map((r) => (Array.isArray(r)
          ? `<tr>${r.map((v) => `<td>${escape(v)}</td>`).join('')}</tr>`
          : `<tr class="line"><td colspan="${b.head.length}">${escape(r.line)}</td></tr>`)).join('')}</tbody></table>`;
    }
  };
  return `<!doctype html><html lang="${lang}" dir="${languageInfo(lang).rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${escape(doc.title)}</title><style>${PRINT_STYLE}</style></head><body><h1>${escape(doc.title)}</h1>${doc.intro.map((x) => `<p class="intro">${escape(x)}</p>`).join('')}${doc.parts.map((p) => `${p.title ? `<h2>${escape(p.title)}</h2>` : ''}${p.blocks.map(block).join('')}`).join('')}</body></html>`;
}

type Format = 'text' | 'html';
const write = (doc: Doc, format: Format, lang: Lang): string => (format === 'text' ? asText(doc) : asHtml(doc, lang));

export const history = (data: Data, result: EngineResult, today: number, o: HistoryOptions, format: Format, lang: Lang = data.settings.language): string =>
  write(historyDoc(data, result, today, o, lang), format, lang);
export const summary = (data: Data, result: EngineResult, today: number, o: SummaryOptions, format: Format, lang: Lang = data.settings.language): string =>
  write(summaryDoc(data, result, today, o, lang), format, lang);

// --- Table file -------------------------------------------------------------------------------------------------

export const CSV_COLUMNS = ['date', 'time', 'hefsek', 'birth', 'place', 'latitude', 'longitude', 'timezone', 'note', 'part'] as const;
const PARTS: readonly PartOfDay[] = ['beforeSunrise', 'day', 'afterSunset'];

/** A cell that a spreadsheet would run as a formula is kept as text. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value) ? `'${value}` : value;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Oldest first, with a byte-order mark so that spreadsheets read Hebrew correctly. The app can read this file back. */
export function historyCsv(data: Data, o: HistoryOptions): string {
  const lines = data.cycles.filter((c) => inRange(c.date, o.range)).map((c) => [
    c.date, c.partOnly ? '' : c.time, c.hefsek?.date ?? '', c.birth ? '1' : '', c.location.name, String(c.location.lat), String(c.location.lon), c.location.tz,
    o.notes ? c.note ?? '' : '', c.partOnly ?? '',
  ].map(cell).join(','));
  return `\uFEFF${[CSV_COLUMNS.join(','), ...lines].join('\r\n')}\r\n`;
}

// --- Reading a history from a table file or from typed lines ----------------------------------------------------------

export interface ImportProblem {
  /** 1 for the first line. */
  line: number;
  type: 'date' | 'time' | 'hefsek' | 'place';
  text: string;
}

export interface ImportResult {
  cycles: StoredCycle[];
  problems: ImportProblem[];
}

/** YYYY-MM-DD, or day first: 5.9.2026, 5/9/2026, 5-9-26. Null when it is not a real date. */
export function readDate(text: string): string | null {
  const s = text.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const local = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})$/.exec(s);
  const parts = iso ? [iso[1]!, iso[2]!, iso[3]!] : local ? [local[3]!.length === 2 ? `20${local[3]}` : local[3]!, local[2]!, local[1]!] : null;
  if (!parts) return null;
  const candidate = `${parts[0]}-${parts[1]!.padStart(2, '0')}-${parts[2]!.padStart(2, '0')}`;
  try {
    return isoFromDay(dayFromIso(candidate)) === candidate ? candidate : null;
  } catch {
    return null;
  }
}

export function readTime(text: string): string | null {
  const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(text.trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null;
}

/** Splits delimited text, honouring quoted cells. */
function table(text: string, delimiter: string): { line: number; cells: string[] }[] {
  const out: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let value = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const endCell = (): void => { cells.push(value.trim()); value = ''; };
  const endRow = (): void => {
    endCell();
    if (cells.some((c) => c !== '')) out.push({ line: start, cells });
    cells = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') quoted = false;
      else value += ch;
      if (ch === '\n') line++;
    } else if (ch === '"' && value.trim() === '') { quoted = true; value = ''; }
    else if (ch === delimiter) endCell();
    else if (ch === '\n') { endRow(); line++; start = line; }
    else if (ch !== '\r') value += ch;
  }
  endRow();
  return out;
}

const YES = new Set(['1', 'true', 'yes', 'x', 'v', 'כן', 'oui', 'sí', 'si', 'да']);
const ALIASES: Record<string, (typeof CSV_COLUMNS)[number]> = { 'תאריך': 'date', 'שעה': 'time', 'הפסק': 'hefsek', 'הפסק טהרה': 'hefsek', 'לידה': 'birth', 'מקום': 'place', 'הערה': 'note' };

/**
 * Accepts the app's own table file, another table with a heading row (date, time, hefsek …), or typed lines of
 * "date time [hefsek date]". Nothing is guessed: a line without a time is reported, because the time sets the onah. Only the
 * app's own file can say which part of the day it was when the hour is not known.
 */
export function readHistory(input: string, location: GeoLocation): ImportResult {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.split('\n').find((l) => l.trim() !== '') ?? '';
  const delimiter = [',', ';', '\t'].find((d) => firstLine.includes(d));
  const lines = delimiter
    ? table(text, delimiter)
    : text.split('\n').map((l, i) => ({ line: i + 1, cells: l.trim().split(/\s+/).filter(Boolean) })).filter((r) => r.cells.length > 0);
  const names = (lines[0]?.cells ?? []).map((c) => c.toLowerCase()).map((c) => ALIASES[c] ?? CSV_COLUMNS.find((k) => k === c));
  const headed = names.includes('date');
  const column = (name: (typeof CSV_COLUMNS)[number]): number => (headed ? names.indexOf(name) : CSV_COLUMNS.indexOf(name));
  const cycles: StoredCycle[] = [];
  const problems: ImportProblem[] = [];
  for (const { line, cells } of headed ? lines.slice(1) : lines) {
    const get = (name: (typeof CSV_COLUMNS)[number]): string => cells[column(name)]?.trim() ?? '';
    const date = readDate(get('date'));
    const partOnly = get('time') === '' ? PARTS.find((p) => p === get('part')) : undefined;
    const hefsekText = get('hefsek');
    const hefsek = hefsekText ? readDate(hefsekText) : null;
    const report = (type: ImportProblem['type']): void => void problems.push({ line, type, text: cells.join(' ') });
    if (!date) { report('date'); continue; }
    if (hefsekText && !hefsek) { report('hefsek'); continue; }
    let place = location;
    if (get('timezone') || get('latitude') || get('longitude')) {
      const lat = Number(get('latitude'));
      const lon = Number(get('longitude'));
      let known = get('latitude') !== '' && get('longitude') !== '' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
      try {
        new Intl.DateTimeFormat('en', { timeZone: get('timezone') });
      } catch {
        known = false;
      }
      if (!known || !get('timezone')) { report('place'); continue; }
      place = { name: get('place'), lat, lon, tz: get('timezone') };
    }
    let time: string | null = null;
    try {
      time = partOnly ? startOfPart(partOnly, dayFromIso(date), place) : readTime(get('time'));
    } catch (e) {
      if (!(e instanceof NoSunTimesError)) throw e;
    }
    if (!time) { report('time'); continue; }
    const note = get('note').replace(/^'(?=[=+\-@])/, '');
    cycles.push({
      id: newId(), date, time, ...(partOnly ? { partOnly } : {}), location: place, decisions: [], ...(YES.has(get('birth').toLowerCase()) ? { birth: true } : {}),
      ...(note ? { note } : {}), ...(hefsek ? { hefsek: { id: newId(), date: hefsek } } : {}),
    });
  }
  return { cycles, problems };
}

// --- Phone calendar, and a message to a partner -------------------------------------------------------------------------

export interface ShareChoice {
  hefsek: boolean;
  immersion: boolean;
  onot: boolean;
  /** Neutral words instead of the real terms. */
  discreet: boolean;
}

/**
 * A file in the phone's calendar may be seen by anyone, so its words say nothing. A partner has to understand the message,
 * so its words are neutral ones that both of them know. Words that she wrote herself come before either.
 */
type Reader = 'calendar' | 'partner';

function word(term: 'hefsek' | 'immersion' | 'onah', data: Data, discreet: boolean, reader: Reader, lang: Lang): string {
  const c = texts(common, lang);
  const t = texts(exportStrings, lang);
  const neutral = { hefsek: t.partnerWordHefsek, immersion: t.partnerWordImmersion, onah: t.partnerWordOnah };
  if (discreet && reader === 'partner') return data.settings.reminders.discreetWords[term]?.trim() || neutral[term];
  if (discreet) return data.settings.reminders.discreetWords[term]?.trim() || defaultWord(term, lang);
  return { hefsek: c.hefsek, immersion: c.immersion, onah: `${c.nightOnah} / ${c.dayOnah}` }[term];
}

interface Entry {
  key: string;
  title: string;
  /** All day, on a civil date. */
  day?: number;
  from?: number;
  to?: number;
  onah?: ExpectedOnah;
}

/** A day and the minutes of the clock on it. */
type Now = Pick<LocalMoment, 'day' | 'minutes'>;

function entries(data: Data, result: EngineResult, now: Now, o: ShareChoice, reader: Reader, lang: Lang): Entry[] {
  const out: Entry[] = [];
  if (o.hefsek && result.next.action === 'hefsek' && !data.settings.minhagPending) {
    out.push({ key: 'hefsek', title: word('hefsek', data, o.discreet, reader, lang), day: result.next.earliestDay });
  }
  if (o.immersion && result.immersion && result.immersion.eveningDay >= now.day) {
    out.push({ key: 'immersion', title: word('immersion', data, o.discreet, reader, lang), day: result.immersion.eveningDay });
  }
  if (o.onot) {
    const seen = new Set<string>();
    for (const x of result.expected) {
      const key = `onah-${x.first}-${x.last}`;
      // Two causes for the same onah are one entry in a calendar.
      if (isOver(x.to, now) || seen.has(key)) continue;
      seen.add(key);
      out.push({ key, title: o.discreet ? word('onah', data, true, reader, lang) : onahName(x, lang), from: x.from.instant, to: x.to.instant, onah: x });
    }
  }
  return out;
}

const icsDate = (day: number): string => isoFromDay(day).replace(/-/g, '');
const icsTime = (instant: number): string => new Date(instant).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const icsText = (s: string): string => s.replace(/[\\;,]/g, (ch) => `\\${ch}`).replace(/\r?\n/g, '\\n');

/** Lines over 75 bytes continue on the next one after a space, without splitting a letter. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  let out = '';
  let size = 0;
  for (const ch of line) {
    const n = bytes.encode(ch).length;
    if (size + n > 74) { out += '\r\n '; size = 1; }
    out += ch;
    size += n;
  }
  return out;
}

export function calendarFile(data: Data, result: EngineResult, now: Now, o: ShareChoice, stamp: number = Date.now(), lang: Lang = data.settings.language): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tal//Calendar//HE', 'CALSCALE:GREGORIAN'];
  for (const e of entries(data, result, now, o, 'calendar', lang)) {
    lines.push('BEGIN:VEVENT', `UID:${e.key}-${e.day ?? e.from}@tal.invalid`, `DTSTAMP:${icsTime(stamp)}`);
    if (e.day !== undefined) lines.push(`DTSTART;VALUE=DATE:${icsDate(e.day)}`, `DTEND;VALUE=DATE:${icsDate(e.day + 1)}`);
    else lines.push(`DTSTART:${icsTime(e.from!)}`, `DTEND:${icsTime(e.to!)}`);
    lines.push(`SUMMARY:${icsText(e.title)}`, 'CLASS:PRIVATE', 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** What was chosen but has nothing to say now. Left out without a word, it would look like a mistake. */
export const nothingToSay = (data: Data, result: EngineResult, now: Now, o: ShareChoice): ('immersion' | 'hefsek' | 'onot')[] =>
  (['immersion', 'hefsek', 'onot'] as const).filter((k) => o[k]
    && entries(data, result, now, { hefsek: false, immersion: false, onot: false, discreet: true, [k]: true }, 'partner', 'he').length === 0);

/** Only what was chosen, one line each, in the words of the partner's message or of the calendar file. */
export function partnerMessage(
  data: Data, result: EngineResult, now: Now, o: ShareChoice, reader: Reader = 'partner', lang: Lang = data.settings.language,
): string {
  const t = texts(exportStrings, lang);
  const list = entries(data, result, now, o, reader, lang);
  // Neutral words do not tell one onah from another, so what is continuous is one line.
  const whole = o.discreet ? separations(list.flatMap((e) => e.onah ?? [])) : null;
  const lines = list.filter((e) => !whole || !e.onah).map((e) => {
    if (e.key === 'hefsek') return fill(t.partnerHefsek, { word: e.title, date: civilDateText(e.day!, lang) });
    if (e.key === 'immersion') return fill(t.partnerImmersion, { word: e.title, date: civilDateText(e.day!, lang) });
    return fill(t.partnerOnah, { word: e.title, span: span(e.onah!, lang, true) });
  });
  for (const s of whole ?? []) lines.push(fill(t.partnerOnah, { word: word('onah', data, true, reader, lang), span: span(s, lang, true) }));
  return lines.join('\n');
}
