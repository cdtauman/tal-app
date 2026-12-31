/** The month: seven columns, with the night and the day of every date drawn to scale. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { civilFromDay, hebrewFromDay, timeFromMinutes, weekdayOfDay, type EngineResult } from '../../../engine/src/index.ts';
import type { AppData } from '../../core/model.ts';
import { civilDateText, hebrewDayText, hebrewMonthName, hebrewOfDay, weekdayShort, weekdayText } from '../../i18n/dates.ts';
import { currentLang, languageInfo, texts } from '../../i18n/index.ts';
import { calendarStrings, holidayStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import {
  bandsOnDay, dayInfo, monthRange, monthWeeks, weekBands, type Band, type DayInfo, type DayWord, type MonthRef, type PlacedBand,
} from '../../logic/calendar.ts';
import { kindLetter, kindName } from '../../logic/explain.ts';
import { Icon } from '../../ui/icons.tsx';
import { KindMark } from '../../ui/OnahCard.tsx';

export function wordText(word: DayWord): string {
  return texts(calendarStrings)[`word${word[0]!.toUpperCase()}${word.slice(1)}` as `word${Capitalize<DayWord>}`];
}

export function holidayText(h: DayInfo['holidays'][number], markAbroad: boolean): string {
  const t = texts(holidayStrings);
  return h.diasporaOnly && markAbroad ? `${t[h.key]} (${t.abroad})` : t[h.key];
}

export function bandName(b: Band): string {
  const c = texts(common);
  if (b.kind === 'custom') return b.custom!.name;
  if (b.kind === 'orZarua') return c.orZarua;
  if (b.kind === 'niddah' || b.kind === 'clean') return c[b.kind];
  return kindName(b.kind);
}

/** Night and day of a week as one gradient. The short blend stands for twilight. */
function skyGradient(days: readonly DayInfo[], rtl: boolean): string {
  const stops: string[] = ['var(--sky-night) 0%'];
  const at = (x: number): string => `${((x / 7) * 100).toFixed(2)}%`;
  days.forEach((d, i) => {
    if (!d.sun) return;
    const { rise, set } = d.sun;
    stops.push(`var(--sky-night) ${at(i + rise - 0.03)}`, `var(--sky-day) ${at(i + rise + 0.03)}`);
    stops.push(`var(--sky-day) ${at(i + set - 0.03)}`, `var(--sky-night) ${at(i + set + 0.03)}`);
  });
  return `linear-gradient(to ${rtl ? 'left' : 'right'}, ${stops.join(', ')}, var(--sky-night) 100%)`;
}

const percent = (x: number): string => `${((x / 7) * 100).toFixed(3)}%`;
const placed = (b: PlacedBand): Record<string, string> => ({ insetInlineStart: percent(b.from), width: percent(b.to - b.from) });

/** Where days without a hefsek reach today the colour fades out, since nothing has ended there. */
const fade = (b: PlacedBand): Record<string, string> =>
  (b.ongoing && !b.continuesAfter ? { '--solid': `${(100 - Math.min(100, 85 / (b.to - b.from))).toFixed(2)}%` } : {});

/** Wall-clock time at a band's edge. */
const edgeTime = (position: number): string => timeFromMinutes(Math.round((position - Math.floor(position)) * 1440) % 1440);

function BandBar({ b }: { b: PlacedBand }) {
  const wide = b.to - b.from > 0.9;
  return (
    <span
      class={`band k-${b.kind} ${b.kind === 'orZarua' ? 'mark-orZarua' : ''} ${b.continuesBefore ? 'goes-before' : ''} ${b.continuesAfter ? 'goes-after' : ''}`}
      style={{ ...placed(b), '--lane': String(b.lane) }}
    >
      {!b.continuesBefore && wide && <span class="band-time">{edgeTime(b.start)}</span>}
      <b>{kindLetter(b.kind as Exclude<Band['kind'], 'niddah' | 'clean'>)}</b>
      {!b.continuesAfter && wide && <span class="band-time">{edgeTime(b.end)}</span>}
    </span>
  );
}

interface Props {
  month: MonthRef;
  today: number;
  /** The day that has the keyboard focus or was jumped to. */
  cursor: number;
  data: AppData;
  result: EngineResult;
  bands: readonly Band[];
  /** The immersion nights of earlier cycles. */
  immersions: ReadonlyMap<string, number>;
  onOpen: (day: number) => void;
  onMove: (day: number) => void;
}

export function MonthGrid({ month, today, cursor, data, result, bands, immersions, onOpen, onMove }: Props) {
  const lang = currentLang();
  const { rtl } = languageInfo(lang);
  const t = texts(calendarStrings);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const { first, last } = monthRange(month);
  const weeks = useMemo(() => monthWeeks(month).map((days) => days.map((d) => dayInfo(d, data, result, immersions, today))), [month, data, result, immersions, today]);
  const markAbroad = data.settings.holidays === 'both';

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [cursor, month]);

  // The weeks come in from the side that time moves from.
  const before = useRef(first);
  useLayoutEffect(() => {
    const from = before.current;
    before.current = first;
    if (from === first || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const side = (first > from) === rtl ? -1 : 1;
    grid.current?.querySelectorAll('.week').forEach((week) => {
      week.animate([{ transform: `translateX(${side * 14}%)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
    });
  }, [first]);

  const onKeyDown = (e: KeyboardEvent): void => {
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const step = e.key === forward ? 1 : e.key === back ? -1 : e.key === 'ArrowDown' ? 7 : e.key === 'ArrowUp' ? -7 : 0;
    if (!step) return;
    e.preventDefault();
    moved.current = true;
    onMove(cursor + step);
  };

  const label = (d: DayInfo): string => {
    const on = bandsOnDay(bands, d.day).map(bandName);
    return [
      `${weekdayText(d.day, lang)} ${civilDateText(d.day, lang)}`, hebrewOfDay(d.day, lang), ...(d.day === today ? [t.today] : []),
      ...d.words.map(wordText), ...d.holidays.map((h) => holidayText(h, markAbroad)), ...new Set(on),
      ...(d.hasNote ? [texts(common).note] : []), ...(d.hasObservation ? [t.obsQuestion] : []),
    ].join(', ');
  };

  return (
    <div class="month" ref={grid} onKeyDown={onKeyDown} role="group" aria-label={t.gridHint}>
      <div class="weekdays" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((d) => <span key={d}>{weekdayShort(d, lang)}</span>)}
      </div>
      {weeks.map((days) => {
        const { background, lanes, laneCount } = weekBands(bands, days[0]!.day);
        return (
          <div class="week" key={days[0]!.day} style={{ '--lanes': String(laneCount) }}>
            {background.map((b) => <span key={`${b.kind}${b.start}`} class={`wash wash-${b.kind}${b.ongoing && !b.continuesAfter ? ' is-ongoing' : ''}`} style={{ ...placed(b), ...fade(b) }} />)}
            {days.map((d) => {
              const h = hebrewFromDay(d.day);
              const civil = civilFromDay(d.day);
              const hebrew = hebrewDayText(h.day, lang);
              const main = month.calendar === 'hebrew' ? hebrew : String(civil.day);
              const second = month.calendar === 'hebrew' ? String(civil.day) : hebrew;
              const newMonth = month.calendar === 'civil' && h.day === 1 ? hebrewMonthName(h.year, h.month, lang) : null;
              const outside = d.day < first || d.day > last;
              return (
                <button
                  key={d.day} type="button" data-day={d.day} tabIndex={d.day === cursor ? 0 : -1} aria-label={label(d)}
                  aria-current={d.day === today ? 'date' : undefined}
                  class={`day ${outside ? 'is-outside' : ''} ${d.holidays.some((x) => x.yomTov) || weekdayOfDay(d.day) === 6 ? 'is-rest' : ''}`}
                  onClick={() => onOpen(d.day)}
                >
                  <span class="day-numbers">
                    <span class="day-main">{main}</span>
                    <span class="day-second">{second}</span>
                  </span>
                  {newMonth && <span class="day-month">{newMonth}</span>}
                  {/* A sign and not the word, which anyone who glances at the screen could read. The legend and the day explain it. */}
                  {d.words.map((w) => (w === 'ovulation'
                    ? <span key={w} class="day-star"><Icon name="star" size={16} /></span>
                    : <span key={w} class={`day-word word-${w}`}>{wordText(w)}</span>))}
                  {d.holidays.map((x) => (
                    <span key={x.key} class="day-holiday">{holidayText(x, false)}</span>
                  ))}
                  {(d.hasNote || d.hasObservation) && (
                    <span class="day-marks">
                      {d.hasNote && <KindMark kind="note" />}
                      {d.hasObservation && <span class="mark k-note">?</span>}
                    </span>
                  )}
                </button>
              );
            })}
            {laneCount > 0 && <span class="sky" style={{ background: skyGradient(days, rtl) }} />}
            {lanes.map((b) => <BandBar key={`${b.kind}${b.start}${b.custom?.id ?? ''}`} b={b} />)}
          </div>
        );
      })}
    </div>
  );
}
