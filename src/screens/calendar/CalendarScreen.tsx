import { useMemo, useState } from 'preact/hooks';
import { isoFromDay, type ExpectedOnah } from '../../../engine/src/index.ts';
import type { AppData } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { civilDateNoYear, civilMonthText, hebrewMonthName, hebrewNumeral, hebrewOfDay, timeText, weekdayText } from '../../i18n/dates.ts';
import { currentLang, fill, texts } from '../../i18n/index.ts';
import { appStrings } from '../../i18n/strings/app.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { allBands, allPassed, coveredMonths, headline, isOver, monthOfDay, monthRange, nowHere, separations, shiftMonth, todayHere, type MonthRef } from '../../logic/calendar.ts';
import { SeparationCard } from '../../ui/OnahCard.tsx';
import { Icon } from '../../ui/icons.tsx';
import { Button, confirmAction, Empty, IconButton, More, Notice, Row, Section, toast } from '../../ui/kit.tsx';
import { ImmersionNotes } from '../../ui/ImmersionNotes.tsx';
import { goTo } from '../../ui/nav.ts';
import { LockButton, TestingBar } from '../../ui/TopBar.tsx';
import { PrintPage } from '../contact/FilePages.tsx';
import { MessagePage } from '../contact/MessagePage.tsx';
import { MinhagPage } from '../settings/MinhagPage.tsx';
import { NoteEditor } from '../vestot/NoteEditor.tsx';
import { ObservationEditor } from '../vestot/ObservationEditor.tsx';
import { recordHefsek, shownDate } from './actions.tsx';
import { ActionsMenu, UndoSheet } from './ActionsMenu.tsx';
import { CustomOnahEditor } from './CustomOnahEditor.tsx';
import { DaySheet } from './DaySheet.tsx';
import { GoToDate } from './GoToDate.tsx';
import { HefsekEditor } from './HefsekEditor.tsx';
import { MonthGrid } from './MonthGrid.tsx';
import { PatternQuestions, SkippingNotice, WaitingQuestion } from './PatternQuestions.tsx';
import { SightingForm } from './SightingForm.tsx';

/** What is open above the calendar. */
export type Opened =
  | { type: 'day'; day: number }
  | { type: 'newSighting'; day: number }
  | { type: 'editSighting' | 'editHefsek'; id: string }
  | { type: 'note' | 'observation'; day: number; id?: string }
  | { type: 'custom'; day: number }
  | { type: 'menu' | 'undo' | 'goTo' | 'send' | 'print' | 'minhag' | 'question' };

function monthTitle(ref: MonthRef): string {
  if (ref.calendar === 'civil') return civilMonthText(ref.year, ref.month);
  const year = currentLang() === 'he' ? hebrewNumeral(ref.year % 1000) : String(ref.year);
  return `${hebrewMonthName(ref.year, ref.month)} ${year}`;
}

/** The months of the other calendar, with a year that both share written once. */
function coveredText(month: MonthRef): string {
  const covered = coveredMonths(month).map((ref) => ({ ref, title: monthTitle(ref) }));
  const last = covered[covered.length - 1]!;
  return covered.map(({ ref, title }) => (ref !== last.ref && ref.calendar === 'hebrew' && ref.year === last.ref.year ? hebrewMonthName(ref.year, ref.month) : title)).join(', ');
}

/** Today, and the one message that matters. Tapping it opens the day it speaks of, where the details are. */
function Status({ data, early, openDay }: { data: AppData; early: boolean; openDay: (day: number) => void }) {
  const { result } = useStore();
  const t = texts(calendarStrings);
  const now = nowHere(data);
  const h = headline(result, now, early, data.settings.minhagPending);
  // The day is near, so the year is left out.
  const shownDate = (day: number): string => (data.settings.calendar === 'hebrew' ? hebrewOfDay(day, undefined, false) : civilDateNoYear(day));
  // The name of a day and its date are not split between lines.
  const named = (day: number): string => [weekdayText(day), shownDate(day)].map((x) => x.replaceAll(' ', '\u00a0')).join(', ');
  const today = named(now.day);
  /** From when, or until when if it already began. */
  const separation = (onot: readonly ExpectedOnah[]): string => {
    const s = separations(result.expected).find((x) => x.onot.includes(onot[0]!))!;
    if (s.from.day > now.day) return fill(t.nextOnah, { day: named(s.from.day), time: timeText(s.from) });
    if (s.from.day === now.day && s.from.minutes > now.minutes) return fill(t.onahToday, { time: timeText(s.from) });
    return fill(t.onahNow, { until: s.to.day === now.day ? timeText(s.to) : `${named(s.to.day)}, ${timeText(s.to)}` });
  };
  const clean = (n: number): string => fill(t.todayIs, { what: fill(t.cleanDay, { n }) });
  const text = ((): string => {
    switch (h.type) {
      case 'welcome': return t.welcome;
      case 'today': return fill(t.todayLine, { date: today });
      case 'clean': return clean(h.n);
      case 'immersionTonight': return t.immersionTonight;
      case 'immersionAsk': return t.immersionAsk;
      case 'hefsek': return !early && h.from <= now.day ? t.hefsekOpen : fill(early ? t.earlyArmed : t.canHefsek, { date: shownDate(h.from) });
      case 'immersion': return fill(t.immersionIs, { date: shownDate(h.day) });
      case 'immersionPassed': return allPassed(result, now) ? t.noneAhead : fill(t.immersionPassed, { date: shownDate(h.day) });
      case 'nextSighting': return fill(t.nextSighting, { date: shownDate(h.day) });
      case 'onahToday': case 'nextOnah': return separation(h.onot);
    }
  })();
  const second = h.type === 'clean' ? (h.evening === null ? t.immersionAsk : fill(t.immersionIs, { date: shownDate(h.evening) }))
    : h.type === 'immersionTonight' ? h.n !== null && clean(h.n)
    : h.type !== 'today' && fill(t.todayLine, { date: today });
  // What is true today comes first; a message about another day comes after the date of today.
  const about = h.type === 'clean' || h.type === 'immersionTonight';
  if (h.type === 'welcome') return <p class="status">{text}</p>;
  return (
    <button type="button" class="status" onClick={() => openDay(h.day)}>
      <span>{!about && second && <small>{second}</small>}<span>{text}</span>{about && second && <small>{second}</small>}</span>
    </button>
  );
}

/** Only the signs that can be on the calendar now. */
function Legend({ data, star, waiting }: { data: AppData; star: boolean; waiting: boolean }) {
  const t = texts(calendarStrings);
  const c = texts(common);
  return (
    <More title={t.legend}>
      <ul class="legend">
        {data.cycles.length > 0 && (
          <>
            <li><span class="swatch wash-niddah" />{c.niddah}</li>
            <li><span class="swatch wash-clean" />{c.clean}</li>
            <li><span class="swatch k-separation" />{c.separation}</li>
          </>
        )}
        {waiting && <li class="legend-word"><b>{t.wordOngoing}</b>{t.legendOngoing}</li>}
        {waiting && !data.settings.minhagPending && <li class="legend-word"><b>{t.wordHefsekPossible}</b>{t.legendPossible}</li>}
        {data.customOnot.length > 0 && <li><span class="swatch k-custom" />{c.custom}</li>}
        {star && <li><span class="day-star"><Icon name="star" size={20} /></span>{c.ovulation}</li>}
        {data.notes.length > 0 && <li><span class="mark" aria-hidden="true">{c.letterNote}</span>{c.note}</li>}
        {data.observations.length > 0 && <li><span class="mark" aria-hidden="true">?</span>{t.obsNew}</li>}
      </ul>
    </More>
  );
}

export function CalendarScreen() {
  const store = useStore();
  const { data, settings } = store;
  const { result, error } = store.calculation;
  const t = texts(calendarStrings);
  const today = todayHere(data);
  const [shown, setShown] = useState<MonthRef>(() => monthOfDay(today, settings.calendar));
  const [cursor, setCursor] = useState(today);
  const [opened, setOpened] = useState<Opened | null>(null);
  /** One time only, and forgotten when the calendar is left. */
  const [early, setEarly] = useState(false);
  // Changing the calendar type keeps the same place in time.
  const month = shown.calendar === settings.calendar ? shown : monthOfDay(monthRange(shown).first + 14, settings.calendar);
  const bands = useMemo(() => allBands(data, result, today), [data, result, today]);

  const showDay = (day: number): void => {
    setCursor(day);
    setShown(monthOfDay(day, settings.calendar));
  };
  const turn = (by: 1 | -1): void => {
    const next = shiftMonth(month, by);
    setShown(next);
    const { first, last } = monthRange(next);
    setCursor(today >= first && today <= last ? today : first);
  };
  const move = (day: number): void => {
    setCursor(day);
    const { first, last } = monthRange(month);
    if (day < first || day > last) setShown(monthOfDay(day, settings.calendar));
  };
  const openDay = (day: number): void => {
    setCursor(day);
    if (settings.quickRecord && !error && day <= today) {
      const { next } = result;
      const recorded = data.cycles.some((c) => c.hefsek?.date === isoFromDay(day) || c.date === isoFromDay(day));
      if (!recorded && next.action === 'hefsek' && day >= (early || settings.minhagPending ? next.earliestWithOverride : next.earliestDay)) {
        void recordHefsek(day, early).then((ok) => ok && setEarly(false));
        return;
      }
      if (!recorded && next.action === 'sighting' && (next.afterSunsetOf === null || day > next.afterSunsetOf)) {
        setOpened({ type: 'newSighting', day });
        return;
      }
    }
    setOpened({ type: 'day', day });
  };
  const armEarly = async (): Promise<void> => {
    if (result.next.action !== 'hefsek') return;
    const yes = await confirmAction({
      title: t.earlyTitle, body: <p>{fill(t.earlyBody, { date: shownDate(result.next.earliestDay) })}</p>, confirm: t.earlyConfirm,
    });
    if (!yes) return;
    setEarly(true);
    toast(t.earlyDone);
  };

  const close = (): void => setOpened(null);
  const cycleOf = (id: string) => data.cycles.find((c) => c.id === id);
  // The permission for an early hefsek ends once there is no hefsek to record.
  if (early && result.next.action !== 'hefsek') setEarly(false);
  const canGoEarly = !error && !early && !settings.minhagPending && result.next.action === 'hefsek' && result.next.earliestWithOverride < result.next.earliestDay;
  const now = nowHere(data);
  const upcoming = separations(result.expected).filter((s) => !isOver(s.to, now)).slice(0, 4);
  const passed = !settings.manualMode && allPassed(result, now);
  const thisMonth = monthRange(month).first <= today && today <= monthRange(month).last;

  return (
    <div class="calendar">
      <header class="calendar-top">
        <h1 class="visually-hidden">{texts(appStrings).tabCalendar}</h1>
        {error
          ? <p class="status">{error.type === 'order' ? t.engineOrder : error.type === 'noSunTimes' ? t.engineSun : t.engineOther}</p>
          : <Status data={data} early={early} openDay={(day) => { showDay(day); setOpened({ type: 'day', day }); }} />}
        <LockButton />
        <IconButton icon="more" label={t.menu} onClick={() => setOpened({ type: 'menu' })} />
      </header>
      <TestingBar />
      {settings.manualMode && (
        <div class={`manual-bar${settings.minhagPending ? ' is-pending' : ''}`}>
          <strong>{settings.minhagPending ? t.minhagPending : t.manualOn}</strong>
          {settings.minhagPending
            ? <button type="button" class="link" onClick={() => setOpened({ type: 'minhag' })}>{t.chooseMinhag}</button>
            : <button type="button" class="link" onClick={() => store.updateSettings({ manualMode: false })}>{t.manualOff}</button>}
        </div>
      )}
      {passed && <div class="calendar-notice"><Notice tone="warning">{t.allPassed}</Notice></div>}
      <div class="calendar-notice"><ImmersionNotes /></div>
      <WaitingQuestion onOpen={() => setOpened({ type: 'question' })} />
      <div class="month-head">
        <button type="button" class="icon-button turn-back" aria-label={t.previousMonth} onClick={() => turn(-1)}><Chevron /></button>
        <div class="month-title" aria-live="polite">
          <h2>{monthTitle(month)}</h2>
          <p>{coveredText(month)}</p>
        </div>
        <button type="button" class="icon-button turn-on" aria-label={t.nextMonth} onClick={() => turn(1)}><Chevron /></button>
      </div>
      <MonthGrid month={month} today={today} cursor={cursor} data={data} result={result} bands={bands} immersions={store.pastImmersions} onOpen={openDay} onMove={move} />
      <div class="content">
        {!thisMonth && <Button icon="calendar" onClick={() => showDay(today)}>{t.toToday}</Button>}
        {data.cycles.length + data.customOnot.length + data.notes.length + data.observations.length > 0 && (
          <Legend data={data} star={result.ovulationDay !== null} waiting={data.cycles.length > 0 && !error && result.next.action === 'hefsek'} />
        )}
        {result.skipping && <SkippingNotice alert={result.skipping} />}
        {!settings.manualMode && data.cycles.length > 0 && !error && !passed && (
          <Section title={t.upcoming}>
            {upcoming.length === 0 ? <Empty>{t.upcomingNone}</Empty> : (
              <div class="rows">{upcoming.map((s) => <SeparationCard key={s.first} separation={s} />)}</div>
            )}
            <div class="rows"><Row title={t.upcomingAll} onClick={() => goTo('vestot', 'onot')} /></div>
          </Section>
        )}
      </div>

      {opened?.type === 'day' && (
        <DaySheet day={opened.day} bands={bands} early={early} onEarly={() => void armEarly()} open={setOpened} onClose={close} />
      )}
      {opened?.type === 'newSighting' && <SightingForm day={opened.day} open={setOpened} onClose={() => setOpened({ type: 'day', day: opened.day })} onSaved={close} />}
      {opened?.type === 'editSighting' && cycleOf(opened.id) && <SightingForm cycle={cycleOf(opened.id)!} day={cursor} onClose={close} onSaved={close} />}
      {opened?.type === 'editHefsek' && cycleOf(opened.id)?.hefsek && <HefsekEditor cycle={cycleOf(opened.id)!} onClose={close} />}
      {opened?.type === 'note' && (
        <NoteEditor key={opened.id} {...pick('note', data.notes.find((n) => n.id === opened.id))} date={isoFromDay(opened.day)} onClose={close} />
      )}
      {opened?.type === 'observation' && (
        <ObservationEditor {...pick('item', data.observations.find((o) => o.id === opened.id))} date={isoFromDay(opened.day)} onClose={close} />
      )}
      {opened?.type === 'custom' && <CustomOnahEditor date={isoFromDay(opened.day)} onClose={close} />}
      {opened?.type === 'menu' && (
        <ActionsMenu
          onClose={close} {...(canGoEarly ? { onEarly: () => void armEarly() } : {})}
          onChoose={(target) => setOpened(target === 'note' || target === 'custom' ? { type: target, day: today } : { type: target })}
        />
      )}
      {opened?.type === 'undo' && <UndoSheet onClose={close} />}
      {opened?.type === 'send' && <MessagePage kind="rabbi" withHistory onBack={close} />}
      {opened?.type === 'minhag' && <MinhagPage onBack={close} />}
      {opened?.type === 'print' && <PrintPage onBack={close} />}
      {opened?.type === 'goTo' && <GoToDate day={cursor} onClose={close} onGo={(day) => { showDay(day); close(); }} />}
      {opened?.type === 'question' && <PatternQuestions onClose={close} />}
    </div>
  );
}

/** An optional property that is left out when there is no value. */
const pick = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } =>
  (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" stroke-width={1.9} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}
