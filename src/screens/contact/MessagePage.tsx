/** Writing to the answering rabbi, to support, or to someone the user chose. */
import { useState } from 'preact/hooks';
import { OWNER } from '../../config.ts';
import { newId, type Contact } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { fill, texts } from '../../i18n/index.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { Button, Checkbox, Field, Notice, Page, revealError, Select, TextArea } from '../../ui/kit.tsx';
import { HistoryPicker, rangeIsValid, rangeText, useHistoryChoice, writeHistory } from './HistoryPicker.tsx';
import { ReviewPage, type Outgoing } from './ReviewPage.tsx';

export type MessageKind = 'rabbi' | 'support' | 'personal';

export const looksLikeEmail = (s: string): boolean => /^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(s.trim());

/** What to say about an address that cannot be used. */
export const addressError = (address: string): string => texts(contactStrings)[address.trim() ? 'toBad' : 'toMissing'];

export const roleName = (role: Contact['role']): string => {
  const t = texts(contactStrings);
  return { rabbi: t.roleRabbi, counselor: t.roleCounselor, partner: t.rolePartner, other: t.roleOther }[role];
};

export function MessagePage({ kind, withHistory = false, contact, onBack }: {
  kind: MessageKind;
  /** On only when the user asked to send the history itself. */
  withHistory?: boolean;
  contact?: Contact; onBack: () => void;
}) {
  const store = useStore();
  const t = texts(contactStrings);
  const { contacts } = store.data;
  const fixed = kind === 'rabbi' ? OWNER.answeringRabbi?.email : kind === 'support' ? OWNER.supportEmail : null;
  const [chosen, setChosen] = useState(contact?.id ?? '');
  const [address, setAddress] = useState('');
  const [keep, setKeep] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Contact['role']>('rabbi');
  const [subject, setSubject] = useState(withHistory ? t.history : '');
  const [body, setBody] = useState('');
  const [attach, setAttach] = useState(withHistory);
  const [choice, setChoice] = useHistoryChoice(store, kind === 'support' ? 'history' : 'summary');
  const [tried, setTried] = useState(false);
  const [review, setReview] = useState<Outgoing | null>(null);

  const saved = contacts.find((c) => c.id === chosen);
  const to = fixed ?? saved?.email ?? address.trim();
  const badAddress = !looksLikeEmail(to);
  const empty = !body.trim() && !attach;

  const proceed = (): void => {
    setTried(true);
    if (badAddress || empty || (attach && !rangeIsValid(choice))) return revealError();
    if (!fixed && !saved && keep) {
      const added: Contact = { id: newId(), name: name.trim() || to, email: to, role };
      store.update((d) => { d.contacts.push(added); });
      setChosen(added.id);
    }
    const toName = kind === 'rabbi' && fixed ? OWNER.answeringRabbi?.name : saved?.name;
    setReview({
      to, subject: subject.trim(), ...(toName ? { toName } : {}),
      body: [body.trim(), attach ? writeHistory(store, choice, 'text') : ''].filter(Boolean).join('\n\n'),
      range: attach ? rangeText(store, choice) : null,
    });
  };
  if (review) return <ReviewPage message={review} onBack={() => setReview(null)} onDone={onBack} />;

  return (
    <Page
      title={{ rabbi: t.askRabbi, support: t.support, personal: t.personal }[kind]} onBack={onBack}
      footer={<Button kind="primary" onClick={proceed}>{t.toReview}</Button>}
    >
      {kind === 'rabbi' && (OWNER.answeringRabbi
        ? <p>{fill(t.answering, { name: OWNER.answeringRabbi.name })}</p>
        : <Notice>{t.noRabbi}</Notice>)}
      {kind === 'support' && !fixed && <Notice>{t.noSupport}</Notice>}
      {!fixed && (
        <div class="section">
          {contacts.length > 0 && (
            <Select
              label={t.chooseContact} value={chosen} onChange={setChosen}
              options={[...contacts.map((c) => ({ value: c.id, label: `${c.name} (${roleName(c.role)})` })), { value: '', label: t.otherAddress }]}
            />
          )}
          {!saved && (
            <>
              <Field
                label={t.to} type="email" dir="ltr" autocomplete="off" value={address} onInput={(e) => setAddress(e.currentTarget.value)}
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
