import { useState } from 'preact/hooks';
import type { ResourceEntry } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { fill, plural, texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { resourcesStrings } from '../../i18n/strings/resources.ts';
import { Button, Empty, Field, IconButton } from '../../ui/kit.tsx';
import { CATEGORIES, categoryOf, matches, phoneLink, websiteLink, type Category } from './directory.ts';
import { EntryEditor } from './EntryEditor.tsx';
import { Group } from './Group.tsx';

function Entry({ entry, onEdit }: { entry: ResourceEntry; onEdit: () => void }) {
  const t = texts(resourcesStrings);
  // Checked again here, because an entry can also come from a backup file.
  const website = websiteLink(entry.website);
  return (
    <li class="entry">
      <div class="entry-text">
        <strong>{entry.name}</strong>
        {entry.description && <p class="entry-description">{entry.description}</p>}
        {entry.contact && <p class="row-value">{entry.contact}</p>}
        <div class="entry-links">
          {entry.phones.map((phone) => {
            const link = phoneLink(phone);
            return link && <a key={phone} href={link} aria-label={fill(t.call, { name: entry.name, phone })}><span class="ltr num">{phone}</span></a>;
          })}
          {website && (
            <a href={website} target="_blank" rel="noopener noreferrer" aria-label={fill(t.open, { name: entry.name })}>
              <span class="ltr">{new URL(website).hostname}</span>
            </a>
          )}
        </div>
      </div>
      <IconButton icon="pencil" label={`${texts(common).edit}: ${entry.name}`} onClick={onEdit} />
    </li>
  );
}

export function Directory() {
  const store = useStore();
  const t = texts(resourcesStrings);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ entry?: ResourceEntry; category: Category } | null>(null);
  /** The category of the entry saved last stays open, so the entry is seen. */
  const [shown, setShown] = useState<Category | null>(null);
  const { resources } = store.data;
  const searching = search.trim() !== '';
  const found = resources.filter((r) => matches(r, t[categoryOf(r)], search));
  const groups = CATEGORIES
    .map((category) => ({ category, entries: found.filter((r) => categoryOf(r) === category) }))
    .filter((g) => !searching || g.entries.length > 0);
  return (
    <>
      <h2>{t.directoryTitle}</h2>
      <p class="hint">{t.directoryHint}</p>
      {resources.length === 0 && <Empty>{t.directoryEmpty}</Empty>}
      <div class="button-row"><Button kind="primary" icon="plus" onClick={() => setEditing({ category: 'other' })}>{t.addEntry}</Button></div>
      {(resources.length > 0 || searching) && (
        <Field label={t.search} hint={t.searchHint} type="search" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />
      )}
      <p role="status" class={searching ? '' : 'visually-hidden'}>
        {searching && (found.length === 0 ? t.notFound : plural(t.found, found.length))}
      </p>
      {groups.length > 0 && (
        <div class="rows">
          {groups.map(({ category, entries }) => (
            <Group
              key={category} title={t[category]} count={String(entries.length)} countLabel={plural(t.entries, entries.length)}
              open={searching || shown === category}
            >
              {entries.length === 0 ? (
                <div class="group-empty">
                  <Empty>{t.categoryEmpty}</Empty>
                  <Button icon="plus" onClick={() => setEditing({ category })}>{t.addEntry}</Button>
                </div>
              ) : (
                <ul>{entries.map((entry) => <Entry key={entry.id} entry={entry} onEdit={() => setEditing({ entry, category })} />)}</ul>
              )}
            </Group>
          ))}
        </div>
      )}
      {editing && (
        <EntryEditor
          {...editing} onClose={() => setEditing(null)}
          onSaved={(category) => { setShown(category); setEditing(null); }}
        />
      )}
    </>
  );
}
