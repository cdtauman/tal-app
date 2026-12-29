import { useState } from 'preact/hooks';
import { DEFAULT_REMINDER_TIMES, type ReminderSettings, type ReminderSlot, type ReminderTime } from '../../core/model.ts';
import { plural, texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { reminderStrings } from '../../i18n/strings/reminders.ts';
import { Button, Field, Page, Row, Segmented, Select, Sheet, toast } from '../../ui/kit.tsx';

type Text = keyof (typeof reminderStrings)['he'];

const SLOTS: readonly { slot: ReminderSlot; name: Text; day: 'sameDay' | 'eveningBefore' }[] = [
  { slot: 'hefsek', name: 'slotHefsek', day: 'sameDay' },
  { slot: 'checksMorning', name: 'slotChecksMorning', day: 'sameDay' },
  { slot: 'checksAfternoon', name: 'slotChecksAfternoon', day: 'sameDay' },
  { slot: 'immersion', name: 'slotImmersion', day: 'sameDay' },
  { slot: 'onahFromSunset', name: 'slotOnahFromSunset', day: 'sameDay' },
  { slot: 'onahFromSunrise', name: 'slotOnahFromSunrise', day: 'eveningBefore' },
  { slot: 'ovulation', name: 'slotOvulation', day: 'sameDay' },
  { slot: 'health', name: 'slotHealth', day: 'sameDay' },
];

const HOURS = [1, 2, 3, 4, 5, 6] as const;

export interface ReminderPageProps {
  r: ReminderSettings;
  set: (change: Partial<ReminderSettings>) => void;
  onBack: () => void;
}

export function ReminderTimesPage({ r, set, onBack }: ReminderPageProps) {
  const t = texts(reminderStrings);
  const [open, setOpen] = useState<ReminderSlot | null>(null);
  const editing = SLOTS.find((s) => s.slot === open);
  const inWords = (time: ReminderTime): string => (time.mode === 'clock' ? time.time : plural(t.beforeSunset, time.hours));
  return (
    <Page title={t.times} onBack={onBack}>
      <p class="hint">{t.timesHint}</p>
      <div class="rows">
        {SLOTS.map(({ slot, name, day }) => (
          <Row key={slot} title={t[name]} value={`${t[day]}, ${inWords(r.times[slot])}`} onClick={() => setOpen(slot)} />
        ))}
      </div>
      <Button
        kind="plain"
        onClick={() => {
          set({ times: structuredClone(DEFAULT_REMINDER_TIMES) });
          toast(t.timesReset);
        }}
      >
        {t.resetTimes}
      </Button>
      {editing && (
        <TimeSheet
          title={t[editing.name]} value={r.times[editing.slot]} onClose={() => setOpen(null)}
          onSave={(time) => {
            set({ times: { ...r.times, [editing.slot]: time } });
            setOpen(null);
          }}
        />
      )}
    </Page>
  );
}

function TimeSheet({ title, value, onSave, onClose }: {
  title: string; value: ReminderTime; onSave: (t: ReminderTime) => void; onClose: () => void;
}) {
  const t = texts(reminderStrings);
  const [mode, setMode] = useState(value.mode);
  const [time, setTime] = useState(value.mode === 'clock' ? value.time : '08:00');
  const [hours, setHours] = useState(value.mode === 'beforeSunset' ? value.hours : 2);
  const good = mode === 'beforeSunset' || /^\d{2}:\d{2}$/.test(time);
  return (
    <Sheet
      title={title} onClose={onClose}
      footer={(
        <Button
          kind="primary" disabled={!good}
          onClick={() => onSave(mode === 'clock' ? { mode, time } : { mode, hours })}
        >
          {texts(common).save}
        </Button>
      )}
    >
      <Segmented
        label={t.timeKind} value={mode} onChange={setMode}
        options={[{ value: 'clock', label: t.byClock }, { value: 'beforeSunset', label: t.bySunset }]}
      />
      {mode === 'clock' ? (
        <Field
          label={t.hour} type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)}
          {...(good ? {} : { error: t.badTime })}
        />
      ) : (
        <Select
          label={t.howLong} value={hours} onChange={setHours}
          options={HOURS.map((n): { value: number; label: string } => ({ value: n, label: plural(t.beforeSunset, n) }))}
        />
      )}
    </Sheet>
  );
}
