import { useEffect, useState } from 'preact/hooks';
import type { Contact } from '../../core/model.ts';
import { OWNER } from '../../config.ts';
import { useStore } from '../../core/store.ts';
import { fill, texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { Empty, IconButton, Row, Section } from '../../ui/kit.tsx';
import { doneToast } from '../calendar/actions.tsx';
import { PartnerPage, PhoneCalendarPage, PrintPage, TablePage } from './FilePages.tsx';
import { ImportPage } from './ImportPage.tsx';
import { MessagePage, roleName, type MessageKind } from './MessagePage.tsx';

type Opened = MessageKind | 'partner' | 'print' | 'table' | 'phoneCalendar' | 'import' | Contact;

function Open({ what, onBack }: { what: Opened; onBack: () => void }) {
  if (typeof what === 'object') return <MessagePage kind="rabbi" contact={what} onBack={onBack} />;
  switch (what) {
    case 'partner': return <PartnerPage onBack={onBack} />;
    case 'print': return <PrintPage onBack={onBack} />;
    case 'table': return <TablePage onBack={onBack} />;
    case 'phoneCalendar': return <PhoneCalendarPage onBack={onBack} />;
    case 'import': return <ImportPage onBack={onBack} />;
    default: return <MessagePage kind={what} onBack={onBack} />;
  }
}

export function ContactScreen() {
  const store = useStore();
  const t = texts(contactStrings);
  const [opened, setOpened] = useState<Opened | null>(null);
  // The app was locked while she chose the file: back to where she was.
  useEffect(() => {
    if (store.picked?.for === 'import') setOpened('import');
  }, [store.picked]);
  const { contacts } = store.data;
  const remove = (contact: Contact): void => {
    store.record('deleteContact', (d) => { d.contacts = d.contacts.filter((c) => c.id !== contact.id); });
    doneToast(fill(t.contactDeleted, { name: contact.name }));
  };
  return (
    <div class="content">
      <p class="hint">{t.intro}</p>
      <Section title={t.write}>
        <div class="rows">
          <Row icon="mail" title={t.askRabbi} value={t.askRabbiHint} onClick={() => setOpened('rabbi')} />
          <Row icon="share" title={t.partner} value={t.partnerHint} onClick={() => setOpened('partner')} />
          {OWNER.supportEmail && <Row icon="info" title={t.support} value={t.supportHint} onClick={() => setOpened('support')} />}
        </div>
      </Section>
      <Section title={t.files}>
        <div class="rows">
          <Row icon="print" title={t.print} onClick={() => setOpened('print')} />
          <Row icon="calendar" title={t.phoneCalendar} value={t.phoneCalendarHint} onClick={() => setOpened('phoneCalendar')} />
          <Row icon="list" title={t.table} value={t.tableHint} onClick={() => setOpened('table')} />
          <Row icon="plus" title={t.importTitle} value={t.importHint} onClick={() => setOpened('import')} />
        </div>
      </Section>
      <Section title={t.people}>
        {contacts.length === 0 ? <Empty>{t.noContacts}</Empty> : (
          <ul class="rows">
            {contacts.map((c) => (
              <li key={c.id} class="contact-row">
                <Row title={c.name} value={`${roleName(c.role)}, ${c.email}`} onClick={() => setOpened(c)} />
                <IconButton icon="trash" label={`${texts(common).delete}: ${c.name}`} onClick={() => remove(c)} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      {opened && <Open what={opened} onBack={() => setOpened(null)} />}
    </div>
  );
}
