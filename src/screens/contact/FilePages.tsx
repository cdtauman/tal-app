/** Printing, a table file, a calendar file, and an update for a partner. */
import { useMemo, useState } from 'preact/hooks';
import { dayFromIso } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import { fill, texts } from '../../i18n/index.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { exportStrings } from '../../i18n/strings/exports.ts';
import { nowHere } from '../../logic/calendar.ts';
import { calendarFile, historyCsv, nothingToSay, partnerMessage, type ShareChoice } from '../../logic/exports.ts';
import { ImmersionNotes } from '../../ui/ImmersionNotes.tsx';
import { Button, Checkbox, Field, Notice, Page, revealError, Section, Select, toast, Toggle } from '../../ui/kit.tsx';
import { HistoryPicker, rangeIsValid, rangeText, useHistoryChoice, writeHistory } from './HistoryPicker.tsx';
import { addressError, looksLikeEmail } from './MessagePage.tsx';
import { ReviewPage, shareText } from './ReviewPage.tsx';

export function PrintPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const t = texts(contactStrings);
  const x = texts(exportStrings);
  const [choice, setChoice] = useHistoryChoice(store);
  const valid = rangeIsValid(choice);
  const html = useMemo(() => (valid ? writeHistory(store, choice, 'html') : ''), [choice, valid, store.data]);
  const print = async (): Promise<void> => {
    try {
      await store.platform.print(choice.what === 'summary' ? x.summaryTitle : x.historyTitle, html);
    } catch {
      toast(t.exportFailed);
    }
  };
  return (
    <Page
      title={t.print} onBack={onBack}
      footer={<Button kind="primary" icon="print" disabled={!valid} onClick={() => void print()}>{t.printNow}</Button>}
    >
      <HistoryPicker value={choice} onChange={setChoice} />
      {valid && (
        <Section title={t.preview}>
          <iframe class="print-preview" title={t.preview} sandbox="" srcDoc={html} />
        </Section>
      )}
    </Page>
  );
}

export function TablePage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const t = texts(contactStrings);
  const [choice, setChoice] = useHistoryChoice(store);
  const valid = rangeIsValid(choice);
  const range = valid ? { from: dayFromIso(choice.from), to: dayFromIso(choice.to) } : null;
  const save = (): void => {
    if (range) void shareText('tal.csv', 'text/csv', historyCsv(store.data, { range, notes: choice.notes }));
  };
  return (
    <Page title={t.table} onBack={onBack} footer={<Button kind="primary" icon="share" disabled={!valid} onClick={save}>{t.makeFile}</Button>}>
      <Notice tone="warning">{t.fileWarning}</Notice>
      <HistoryPicker value={choice} onChange={setChoice} kinds={false} />
      {valid && <p>{rangeText(store, choice)}</p>}
    </Page>
  );
}

function ShareToggles({ value, onChange }: { value: ShareChoice; onChange: (v: ShareChoice) => void }) {
  const t = texts(contactStrings);
  return (
    <>
      <div class="rows">
        <Checkbox label={t.shareImmersion} checked={value.immersion} onChange={(immersion) => onChange({ ...value, immersion })} />
        <Checkbox label={t.shareHefsek} checked={value.hefsek} onChange={(hefsek) => onChange({ ...value, hefsek })} />
        <Checkbox label={t.shareOnot} checked={value.onot} onChange={(onot) => onChange({ ...value, onot })} />
      </div>
      <div class="rows">
        <Toggle label={t.discreet} hint={t.discreetHint} checked={value.discreet} onChange={(discreet) => onChange({ ...value, discreet })} />
      </div>
    </>
  );
}

function Missing({ choice }: { choice: ShareChoice }) {
  const store = useStore();
  const t = texts(contactStrings);
  const names = { immersion: t.shareImmersion, hefsek: t.shareHefsek, onot: t.shareOnot };
  const what = nothingToSay(store.data, store.result, nowHere(store.data), choice).map((k) => names[k]);
  return what.length > 0 ? <p class="hint">{fill(t.partnerMissing, { what: what.join(', ') })}</p> : null;
}

const NOTHING: ShareChoice = { hefsek: false, immersion: false, onot: false, discreet: true };
const something = (c: ShareChoice): boolean => c.hefsek || c.immersion || c.onot;

export function PhoneCalendarPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const t = texts(contactStrings);
  const [choice, setChoice] = useState<ShareChoice>(NOTHING);
  const [tried, setTried] = useState(false);
  const now = nowHere(store.data);
  const text = partnerMessage(store.data, store.result, now, choice, 'calendar');
  const save = (): void => {
    setTried(true);
    if (text) void shareText('tal.ics', 'text/calendar', calendarFile(store.data, store.result, now, choice));
    else revealError();
  };
  return (
    <Page title={t.phoneCalendar} onBack={onBack} footer={<Button kind="primary" icon="share" onClick={save}>{t.makeFile}</Button>}>
      <Notice tone="warning">{t.fileWarning}</Notice>
      <ShareToggles value={choice} onChange={setChoice} />
      {choice.immersion && <ImmersionNotes />}
      {tried && !something(choice) && <p class="error" role="alert">{t.partnerChoose}</p>}
      {something(choice) && (
        <Section title={t.preview}>
          {text ? <p class="message-text" dir="auto">{text}</p> : <p class="hint" role={tried ? 'alert' : undefined}>{t.partnerNothing}</p>}
          {text && <Missing choice={choice} />}
        </Section>
      )}
    </Page>
  );
}

export function PartnerPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const t = texts(contactStrings);
  const partners = store.data.contacts.filter((c) => c.role === 'partner');
  const [choice, setChoice] = useState<ShareChoice>(NOTHING);
  const [chosen, setChosen] = useState(partners[0]?.id ?? '');
  const [address, setAddress] = useState('');
  const [tried, setTried] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const saved = partners.find((p) => p.id === chosen);
  const to = saved?.email ?? address.trim();
  const bad = to !== '' && !looksLikeEmail(to);
  const text = partnerMessage(store.data, store.result, nowHere(store.data), choice);
  const proceed = (): void => {
    setTried(true);
    if (bad || !text) revealError();
    else setReviewing(true);
  };
  if (reviewing) {
    return (
      <ReviewPage
        message={{ to: to || null, subject: t.partnerSubject, body: text, range: null, ...(saved ? { toName: saved.name } : {}) }}
        onBack={() => setReviewing(false)} onDone={onBack}
      />
    );
  }
  return (
    <Page
      title={t.partner} onBack={onBack}
      footer={<Button kind="primary" onClick={proceed}>{t.toReview}</Button>}
    >
      {partners.length > 0 && (
        <Select
          label={t.chooseContact} value={chosen} onChange={setChosen}
          options={[...partners.map((p) => ({ value: p.id, label: p.name })), { value: '', label: t.otherAddress }]}
        />
      )}
      {!saved && (
        <Field
          label={t.to} hint={t.toOptional} type="email" dir="ltr" autocomplete="off" value={address} onInput={(e) => setAddress(e.currentTarget.value)}
          {...(tried && bad ? { error: addressError(address) } : {})}
        />
      )}
      <ShareToggles value={choice} onChange={setChoice} />
      {choice.immersion && <ImmersionNotes />}
      {tried && !something(choice) && <p class="error" role="alert">{t.partnerChoose}</p>}
      {something(choice) && (
        <Section title={t.preview}>
          {text ? <p class="message-text" dir="auto">{text}</p> : <p class="hint" role={tried ? 'alert' : undefined}>{t.partnerNothing}</p>}
          {text && <Missing choice={choice} />}
        </Section>
      )}
    </Page>
  );
}
