import { useState } from 'preact/hooks';
import { texts } from '../../i18n/index.ts';
import { resourcesStrings } from '../../i18n/strings/resources.ts';
import { Segmented } from '../../ui/kit.tsx';
import { Checklist } from './Checklist.tsx';
import { Directory } from './Directory.tsx';

export function ResourcesScreen() {
  const t = texts(resourcesStrings);
  const [view, setView] = useState<'checklist' | 'directory'>('checklist');
  return (
    <div class="content">
      <Segmented
        label={t.view} value={view} onChange={setView}
        options={[{ value: 'checklist', label: t.checklist }, { value: 'directory', label: t.directory }]}
      />
      {view === 'checklist' ? <Checklist /> : <Directory />}
    </div>
  );
}
