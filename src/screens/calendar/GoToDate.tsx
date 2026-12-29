import { useState } from 'preact/hooks';
import { dayFromHebrew, dayFromIso, daysInMonth, hebrewFromDay, isoFromDay, monthsInYear } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import { civilDateText, hebrewDayText, hebrewMonthName, hebrewNumeral, hebrewOfDay } from '../../i18n/dates.ts';
import { currentLang, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { Button, Field, Notice, Segmented, Select, Sheet } from '../../ui/kit.tsx';

/** Months of a Hebrew year in the order they come, from Tishrei. */
function monthOrder(year: number): number[] {
  const months = Array.from({ length: monthsInYear(year) }, (_, i) => i + 1);
  return [...months.filter((m) => m >= 7), ...months.filter((m) => m < 7)];
}

export function GoToDate({ day: startDay, onGo, onClose }: { day: number; onGo: (day: number) => void; onClose: () => void }) {
  const store = useStore();
  const lang = currentLang();
  const t = texts(calendarStrings);
  const [type, setType] = useState(store.settings.calendar);
  const [day, setDay] = useState<number | null>(startDay);
  const shown = day ?? startDay;
  const h = hebrewFromDay(shown);
  const setHebrew = (year: number, month: number, date: number): void => {
    const m = Math.min(month, monthsInYear(year));
    setDay(dayFromHebrew(year, m, Math.min(date, daysInMonth(year, m))));
  };
  const years = Array.from({ length: 41 }, (_, i) => hebrewFromDay(startDay).year - 30 + i);
  return (
    <Sheet title={t.goToTitle} onClose={onClose} footer={<Button kind="primary" disabled={day === null} onClick={() => onGo(shown)}>{t.goToShow}</Button>}>
      {store.data.cycles.length === 0 && <Notice>{t.goToEmpty}</Notice>}
      <Segmented
        label={t.goToTitle} value={type} onChange={setType}
        options={[{ value: 'civil', label: t.civilDate }, { value: 'hebrew', label: t.hebrewDate }]}
      />
      {type === 'civil' ? (
        <Field
          label={texts(common).date} type="date" value={day === null ? '' : isoFromDay(day)} hint={hebrewOfDay(shown)}
          onInput={(e) => setDay(e.currentTarget.value ? dayFromIso(e.currentTarget.value) : null)}
        />
      ) : (
        <div class="hebrew-date">
          <Select
            label={texts(common).day} value={h.day} onChange={(d) => setHebrew(h.year, h.month, d)}
            options={Array.from({ length: daysInMonth(h.year, h.month) }, (_, i) => ({ value: i + 1, label: hebrewDayText(i + 1, lang) }))}
          />
          <Select
            label={t.month} value={h.month} onChange={(m) => setHebrew(h.year, m, h.day)}
            options={monthOrder(h.year).map((m) => ({ value: m, label: hebrewMonthName(h.year, m, lang) }))}
          />
          <Select
            label={t.year} value={h.year} onChange={(y) => setHebrew(y, h.month, h.day)}
            options={years.map((y) => ({ value: y, label: lang === 'he' ? hebrewNumeral(y % 1000) : String(y) }))}
          />
          <p class="hint">{civilDateText(shown)}</p>
        </div>
      )}
    </Sheet>
  );
}
