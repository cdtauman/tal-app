/** Writing to a rabbi or a counselor, to support, or to someone the user saved. An address is needed only for mail. */
import { useState } from 'preact/hooks';
import { OWNER } from '../../config.ts';
import { newId, type Contact } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { Button, Checkbox, Field, Notice, Page, revealError, Select, TextArea, useChanged } from '../../ui/kit.tsx';
import { HistoryPicker, rangeIsValid, rangeText, useHistoryChoice, writeHistory } from './HistoryPicker.tsx';
import { ReviewPage, type Outgoing } from './ReviewPage.tsx';

export type MessageKind = 'rabbi' | 'support';

/** The rabbi of the app, in the list of recipients. */
const ANSWERING = 'answering';

export const looksLikeEmail = (s: string): boolean => /^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(s.trim());

/** What to say about an address that cannot be used. */
export const addressError = (address: string): string => texts(contactStrings)[address.trim() ? 'toBad' : 'toMissing'];

export const roleName = (role: Contact['role']): string => {
  const t = texts(contactStrings);
  return { rabbi: t.roleRabbi, counselor: t.roleCounselor, partner: t.rolePartner, other: t.roleOther }[role];
};

export function MessagePage({ kind, withHistory = false, contact, start, onBack }: {
  kind: MessageKind;
  /** On only when the user asked to send the history itself. */
  withHistory?: boolean;
  contact?: Contact;
  /** What is already written when the page opens. */
  start?: { subject: string; body: string };
  onBack: () => void;
}) {
  const store = useStore();
  const t = texts(contactStrings);
  const { contacts } = store.data;
  const fixed = kind === 'support' ? OWNER.supportEmail : null;
  const answering = kind === 'rabbi' ? OWNER.answeringRabbi : null;
  const [chosen, setChosen] = useState(contact?.id ?? '');
  const [address, setAddress] = useState('');
  const [keep, setKeep] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Contact['role']>('rabbi');
  const [subject, setSubject] = useState(start?.subject ?? (withHistory ? t.history : ''));
  const [body, setBody] = useState(start?.body ?? '');
  const [attach, setAttach] = useState(withHistory);
  const [choice, setChoice] = useHistoryChoice(store, kind === 'support' ? 'history' : 'summary');
  const [tried, setTried] = useState(false);
  const [review, setReview] = useState<Outgoing | null>(null);

  const changed = useChanged(address, name, subject, body);

  const saved = contacts.find((c) => c.id === chosen);
  const known = fixed ?? (chosen === ANSWERING ? answering?.email : saved?.email);
  const to = known ?? address.trim();
  // Without an address the message can still be shared or copied. One that was written has to be right.
  const badAddress = known === undefined || known === null ? (to !== '' || keep) && !looksLikeEmail(to) : false;
  const empty = !body.trim() && !attach;

  const proceed = (): void => {
    setTried(true);
    if (badAddress || empty || (attach && !rangeIsValid(choice))) return revealError();
    if (!known && keep) {
      const added: Contact = { id: newId(), name: name.trim() || to, email: to, role };
      store.update((d) => { d.contacts.push(added); });
      setChosen(added.id);
    }
    const toName = chosen === ANSWERING ? answering?.name : saved?.name;
    setReview({
      to: to || null, subject: subject.trim(), ...(toName ? { toName } : {}),
      body: [body.trim(), attach ? writeHistory(store, choice, 'text') : ''].filter(Boolean).join('\n\n'),
      range: attach ? rangeText(store, choice) : null,
    });
  };
  if (review) return <ReviewPage message={review} onBack={() => setReview(null)} onDone={onBack} />;

  return (
    <Page
      title={contact?.name ?? (withHistory ? texts(calendarStrings).menuSend : kind === 'rabbi' ? t.askRabbi : t.support)} onBack={onBack}
      unsaved={changed && texts(common).unsavedText}
      footer={<Button kind="primary" onClick={proceed}>{t.toReview}</Button>}
    >
      {kind === 'support' && !fixed && <Notice>{t.noSupport}</Notice>}
      {!fixed && (
        <div class="section">
          {(contacts.length > 0 || answering) && (
            <Select
              label={t.chooseContact} value={chosen} onChange={setChosen}
              options={[
                ...(answering ? [{ value: ANSWERING, label: answering.name }] : []),
                ...contacts.map((c) => ({ value: c.id, label: `${c.name} (${roleName(c.role)})` })), { value: '', label: t.otherAddress },
              ]}
            />
          )}
          {!known && (
            <>
              <Field
                label={t.to} hint={t.toOptional} type="email" dir="ltr" autocomplete="off" value={address} onInput={(e) => setAddress(e.currentTarget.value)}
                {...(tried && badAddress ? { error: addressError(address) } : {})}
              />
              <Checkbox label={t.saveContact} checked={keep} onChange={setKeep} />
              {keep && (
                <div class="field-pair">
                  <Field label={t.contactName} value={name} maxLength={60} onInput={(e) => setName(e.currentTarget.value)} />
                  <Select
                    label={t.role} value={role} onChange={setRole}
                    options={(['rabbi', 'counselor', 'partner', 'other'] as const).map((r) => ({ value: r, label: roleName(r) }))}
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
      <Field label={t.subject} value={subject} maxLength={150} onInput={(e) => setSubject(e.currentTarget.value)} />
      <TextArea
        label={t.body} value={body} rows={6} onInput={(e) => setBody(e.currentTarget.value)}
        {...(tried && empty ? { error: t.emptyMessage } : {})}
      />
      <div class="rows">
        <Checkbox label={t.attach} checked={attach} onChange={setAttach} />
      </div>
      {attach && <HistoryPicker value={choice} onChange={setChoice} />}
    </Page>
  );
}
