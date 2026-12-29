import { useState } from 'preact/hooks';
import { texts } from '../../i18n/index.ts';
import { vestotStrings } from '../../i18n/strings/vestot.ts';
import { Segmented } from '../../ui/kit.tsx';
import type { VestotView } from '../../ui/nav.ts';
import { HistoryView } from './HistoryView.tsx';
import { NotesView } from './NotesView.tsx';
import { OnotView } from './OnotView.tsx';
import { StatisticsView } from './StatisticsView.tsx';

const VIEWS: readonly VestotView[] = ['history', 'onot', 'notes', 'statistics'];

export function VestotScreen({ view: first }: { view: VestotView }) {
  const [view, setView] = useState<VestotView>(first);
  const t = texts(vestotStrings);
  return (
    <div class="content">
      <Segmented label={t.view} value={view} onChange={setView} options={VIEWS.map((value) => ({ value, label: t[value] }))} />
      {view === 'history' && <HistoryView />}
      {view === 'onot' && <OnotView />}
      {view === 'notes' && <NotesView />}
      {view === 'statistics' && <StatisticsView />}
    </div>
  );
}
