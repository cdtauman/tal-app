import { useState } from 'preact/hooks';
import { newId, type ResourceEntry } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { resourcesStrings } from '../../i18n/strings/resources.ts';
import { Button, Field, revealError, Select, Sheet, TextArea, toast, useChanged } from '../../ui/kit.tsx';
import { doneToast } from '../calendar/actions.tsx';
import { CATEGORIES, categoryOf, phoneLink, websiteLink, type Category } from './directory.ts';

/** Without `entry` a new one is written, in `category`. Deleting is immediate and can be undone. */
export function EntryEditor({ entry, category: firstCategory, onClose, onSaved }: {
  entry?: ResourceEntry; category: Category; onClose: () => void; onSaved: (category: Category) => void;
}) {
  const store = useStore();
  const t = texts(resourcesStrings);
  const c = texts(common);
  const [category, setCategory] = useState<Category>(entry ? categoryOf(entry) : firstCategory);
  const [name, setName] = useState(entry?.name ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [contact, setContact] = useState(entry?.contact ?? '');
  const [phones, setPhones] = useState<readonly string[]>(entry?.phones.length ? entry.phones : ['']);
  const [website, setWebsite] = useState(entry?.website ?? '');
  /** Mistakes are pointed out after the first try to save, not while typing. */
  const [tried, setTried] = useState(false);

  const changed = useChanged(category, name, description, contact, phones, website);

  const phoneIsWrong = (p: string): boolean => p.trim() !== '' && phoneLink(p) === null;
  const websiteIsWrong = website.trim() !== '' && websiteLink(website) === null;

  const save = (): void => {
    if (!name.trim() || websiteIsWrong || phones.some(phoneIsWrong)) {
      setTried(true);
      return revealError();
    }
    const saved: ResourceEntry = {
      id: entry?.id ?? newId(), category, name: name.trim(), description: description.trim(), contact: contact.trim(),
      phones: phones.map((p) => p.trim()).filter(Boolean), website: websiteLink(website) ?? '',
    };
    store.record(entry ? 'editResource' : 'addResource', (d) => {
      d.resources = entry ? d.resources.map((r) => (r.id === entry.id ? saved : r)) : [...d.resources, saved];
    });
    toast(c.saved);
    onSaved(category);
  };
  const remove = (): void => {
    store.record('deleteResource', (d) => { d.resources = d.resources.filter((r) => r.id !== entry!.id); });
    doneToast(fill(t.deleted, { name: entry!.name }));
    onClose();
  };
  return (
    <Sheet
      title={entry ? t.editEntry : t.addEntry} onClose={onClose} unsaved={changed && c.unsavedText}
      footer={(
        <>
          <Button kind="primary" onClick={save}>{c.save}</Button>
          {entry && <Button icon="trash" onClick={remove}>{c.delete}</Button>}
        </>
      )}
    >
      <div class="entry-fields">
        <Field label={c.name} value={name} data-autofocus autocomplete="off" onInput={(e) => setName(e.currentTarget.value)} {...(tried && !name.trim() ? { error: texts(calendarStrings).nameRequired } : {})} />
        <Select label={t.category} value={category} onChange={setCategory} options={CATEGORIES.map((value) => ({ value, label: t[value] }))} />
        {phones.map((phone, i) => (
          <Field
            key={i} label={phones.length > 1 ? `${t.phone} ${i + 1}` : t.phone} type="tel" dir="ltr" autocomplete="off" value={phone}
            onInput={(e) => { const typed = e.currentTarget.value; setPhones(phones.map((p, at) => (at === i ? typed : p))); }}
            {...(tried && phoneIsWrong(phone) ? { error: t.phoneWrong } : {})}
          />
        ))}
        {phones.every((p) => p.trim()) && <div><Button icon="plus" onClick={() => setPhones([...phones, ''])}>{t.anotherPhone}</Button></div>}
        <Field
          label={t.website} type="text" inputMode="url" dir="ltr" autocomplete="off" autocapitalize="none" value={website}
          onInput={(e) => setWebsite(e.currentTarget.value)}
          {...(tried && websiteIsWrong ? { error: t.websiteWrong } : {})}
        />
        <Field label={t.contact} autocomplete="off" value={contact} onInput={(e) => setContact(e.currentTarget.value)} />
        <TextArea label={t.description} rows={3} value={description} onInput={(e) => setDescription(e.currentTarget.value)} />
      </div>
    </Sheet>
  );
}
