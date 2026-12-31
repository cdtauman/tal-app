import { useMemo, useState } from 'preact/hooks';
import { isoFromDay, localMoment } from '../../../engine/src/index.ts';
import type { AppData } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { civilDateNoYear, civilMonthText, hebrewMonthName, hebrewNumeral, hebrewOfDay, momentBrief, weekdayText } from '../../i18n/dates.ts';
import { currentLang, fill, texts } from '../../i18n/index.ts';
import { appStrings } from '../../i18n/strings/app.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { activeLocation, allBands, allPassed, coveredMonths, headline, monthOfDay, monthRange, shiftMonth, todayHere, type MonthRef } from '../../logic/calendar.ts';
import { kindName } from '../../logic/explain.ts';
import { KindMark, OnahCard, onahTitle } from '../../ui/OnahCard.tsx';
import { Icon } from '../../ui/icons.tsx';
import { Button, confirmAction, Empty, IconButton, More, Notice, Row, Section, toast } from '../../ui/kit.tsx';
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
import { PatternQuestions, SkippingNotice } from './PatternQuestions.tsx';
import { SightingForm } from './SightingForm.tsx';

/** What is open above the calendar. */
export type Opened =
  | { type: 'day'; day: number }
  | { type: 'newSighting'; day: number }
  | { type: 'editSighting' | 'editHefsek'; id: string }
  | { type: 'note' | 'observation'; day: number; id?: string }
  | { type: 'custom'; day: number }
  | { type: 'menu' | 'undo' | 'goTo' | 'send' | 'print' | 'minhag' };

function monthTitle(ref: MonthRef): string {
  if (ref.calendar === 'civil') return civilMonthText(ref.year, ref.month);
  const year = currentLang() === 'he' ? hebrewNumeral(ref.year % 1000) : String(ref.year);
  return `${hebrewMonthName(ref.year, ref.month)} ${year}`;
}

/** Today, and the one message that matters. Tapping it opens the day it speaks of, where the details are. */
function Status({ data, early, openDay }: { data: AppData; early: boolean; openDay: (day: number) => void }) {
  const { result } = useStore();
  const t = texts(calendarStrings);
  const now = localMoment(Date.now(), activeLocation(data).tz);
  const h = headline(result, now, early, data.settings.minhagPending);
  // The day is near, so the year is left out.
  const shownDate = (day: number): string => (data.settings.calendar === 'hebrew' ? hebrewOfDay(day, undefined, false) : civilDateNoYear(day));
  const today = `${weekdayText(now.day)}, ${shownDate(now.day)}`;
  const clean = (n: number): string => fill(t.todayIs, { what: fill(t.cleanDay, { n }) });
  const text = ((): string => {
    switch (h.type) {
      case 'welcome': return t.welcome;
      case 'today': return fill(t.todayLine, { date: today });
      case 'clean': return clean(h.n);
      case 'immersionTonight': return t.immersionTonight;
      case 'hefsek': return fill(early ? t.earlyArmed : t.canHefsek, { date: shownDate(h.from) });
      case 'immersion': return fill(t.immersionIs, { date: shownDate(h.day) });
      case 'immersionPassed': return fill(t.immersionPassed, { date: shownDate(h.day) });
      case 'nextSighting': return fill(t.nextSighting, { date: shownDate(h.day) });
      case 'onahToday': return fill(t.onahToday, { onot: names(h.onot) });
      case 'nextOnah': return fill(t.nextOnah, { onot: names(h.onot), when: momentBrief(h.onot[0]!.from) });
    }
  })();
  const second = h.type === 'clean' ? fill(t.immersionIs, { date: shownDate(h.evening) })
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

const names = (onot: Parameters<typeof onahTitle>[0][]): string => [...new Set(onot.map(onahTitle))].join(', ');

function Legend() {
  const t = texts(calendarStrings);
  const c = texts(common);
  return (
    <More title={t.legend}>
      <ul class="legend">
        <li><span class="swatch wash-niddah" />{c.niddah}</li>
        <li><span class="swatch wash-clean" />{c.clean}</li>
        {(['interval', 'onahBeinonit', 'dayOfMonth', 'fixed'] as const).map((k) => <li key={k}><KindMark kind={k} />{kindName(k)}</li>)}
        <li><KindMark kind="orZarua" />{c.orZarua}</li>
        <li><KindMark kind="custom" />{c.custom}</li>
        <li><KindMark kind="note" />{c.note}</li>
        <li><span class="mark k-note" aria-hidden="true">?</span>{t.addObservation}</li>
        <li><span class="day-star"><Icon name="star" size={20} /></span>{c.ovulation}</li>
      </ul>
      <p class="legend-sky"><span class="swatch swatch-sky" />{t.legendSky}</p>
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
    if (settings.quickRecord && !error) {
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
  const upcoming = result.expected.filter((o) => o.to.day >= today).slice(0, 4);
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
      <div class="month-head">
        <button type="button" class="icon-button turn-back" aria-label={t.previousMonth} onClick={() => turn(-1)}><Chevron /></button>
        <div class="month-title" aria-live="polite">
          <h2>{monthTitle(month)}</h2>
          <p>{coveredMonths(month).map(monthTitle).join(' / ')}</p>
        </div>
        <button type="button" class="icon-button turn-on" aria-label={t.nextMonth} onClick={() => turn(1)}><Chevron /></button>
      </div>
      <MonthGrid month={month} today={today} cursor={cursor} data={data} result={result} bands={bands} immersions={store.pastImmersions} onOpen={openDay} onMove={move} />
      <div class="content">
        {!thisMonth && <Button icon="calendar" onClick={() => showDay(today)}>{t.toToday}</Button>}
        <Legend />
        {result.skipping && <SkippingNotice alert={result.skipping} />}
        {!settings.manualMode && data.cycles.length > 0 && !error && (
          <Section title={t.upcoming}>
            {upcoming.length === 0 ? (allPassed(result, today) ? <Notice tone="warning">{t.allPassed}</Notice> : <Empty>{t.upcomingNone}</Empty>) : (
              <div class="rows">{upcoming.map((o) => <OnahCard key={`${o.kind}${o.orZarua}${o.first}`} onah={o} />)}</div>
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
          onChoose={(target) => setOpened(target === 'note' || target === 'custom' ? { type: target, day: cursor } : { type: target })}
        />
      )}
      {opened?.type === 'undo' && <UndoSheet onClose={close} />}
      {opened?.type === 'send' && <MessagePage kind="rabbi" withHistory onBack={close} />}
      {opened?.type === 'minhag' && <MinhagPage onBack={close} />}
      {opened?.type === 'print' && <PrintPage onBack={close} />}
      {opened?.type === 'goTo' && <GoToDate day={cursor} onClose={close} onGo={(day) => { showDay(day); close(); }} />}
      {!opened && <PatternQuestions />}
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
