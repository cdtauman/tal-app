/** Reading an earlier history from a table file or from typed lines. Nothing is added before it is shown. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GeoLocation } from '../../../engine/src/index.ts';
import { BLOCKING, computeHistory, recordProblems, sortCycles } from '../../core/history.ts';
import { useStore } from '../../core/store.ts';
import { fill, plural, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { readHistory, type ImportProblem } from '../../logic/exports.ts';
import { Changes } from '../../ui/Changes.tsx';
import { Button, Notice, Page, Row, Section, TextArea, toast } from '../../ui/kit.tsx';
import { doneToast, problemText } from '../calendar/actions.tsx';
import { LocationPicker } from '../settings/LocationPicker.tsx';

export function ImportPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const { data, settings } = store;
  const t = texts(contactStrings);
  const [text, setText] = useState('');
  const [place, setPlace] = useState<GeoLocation>(settings.location);
  const [picking, setPicking] = useState(false);
  const [checked, setChecked] = useState(false);

  const read = useMemo(() => {
    if (!checked) return null;
    const { cycles, problems } = readHistory(text, place);
    const known = new Set(data.cycles.map((c) => c.date));
    const fresh = cycles.filter((c) => !known.has(c.date));
    const merged = sortCycles([...data.cycles, ...fresh]);
    const found = recordProblems(merged, settings);
    const blocking = found.filter((p) => BLOCKING.includes(p.type));
    // An early hefsek that was shown here and accepted is recorded as accepted.
    const early = new Set(found.filter((p) => p.type === 'hefsekEarly').map((p) => p.cycleId));
    const ready = merged.map((c) => (early.has(c.id) && c.hefsek ? { ...c, hefsek: { ...c.hefsek, early: true } } : c));
    const after = blocking.length ? null : computeHistory(ready, settings.rules, settings.manualMode);
    return { problems, fresh, knownCount: cycles.length - fresh.length, found, blocking, merged, ready, after };
  }, [checked, text, place, data, settings]);

  // The results are below a long field: without this, the button seems to do nothing.
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (checked) results.current?.scrollIntoView({ block: 'start' });
  }, [checked, text]);

  const change = (value: string): void => { setText(value); setChecked(false); };
  // In the store, because the app may lock while the file is being chosen (see `Store.picked`).
  const picked = store.picked?.for === 'import' ? store.picked : null;
  useEffect(() => () => store.dropPicked(), []);
  useEffect(() => {
    if (!picked) return;
    if (picked.text === null) toast(t.exportFailed);
    else { setText(picked.text); setChecked(true); }
  }, [picked]);
  const reason: Record<ImportProblem['type'], string> = { date: t.badDate, time: t.badTime, hefsek: t.badHefsek, place: t.badPlace };
  const possible = read !== null && read.fresh.length > 0 && read.after !== null && read.after.error === null;
  const add = (): void => {
    if (!read || !possible) return;
    store.record('importHistory', (d) => { d.cycles = read.ready; });
    doneToast(t.importDone);
    onBack();
  };
  return (
    <Page
      title={t.importTitle} onBack={onBack} unsaved={text.trim() !== '' && texts(common).unsavedText}
      footer={possible
        ? <Button kind="primary" onClick={add}>{t.importAdd}</Button>
        : <Button kind="primary" disabled={!text.trim() || checked} onClick={() => setChecked(true)}>{t.importCheck}</Button>}
    >
      <Button icon="list" onClick={() => void store.pickFile('import', '.csv,.txt,text/csv,text/plain')}>{t.importFile}</Button>
      <div>
        <p class="hint">{t.importIntro}</p>
        {/* From left to right, as it is typed: inside a Hebrew line the two dates would change places. */}
        <dl class="import-example" dir="ltr">
          <div><dt>{t.importColDate}</dt><dd>20.10.2026</dd></div>
          <div><dt>{t.importColTime}</dt><dd>09:30</dd></div>
          <div><dt>{t.importColHefsek}</dt><dd>25.10.2026</dd></div>
        </dl>
      </div>
      <TextArea label={t.importText} dir="ltr" rows={7} value={text} onInput={(e) => change(e.currentTarget.value)} />
      <div class="rows"><Row icon="pin" title={t.importPlace} value={place.name} onClick={() => setPicking(true)} /></div>
      {read && (
        <div class="import-results" ref={results} role="status">
          <Section>
            {read.fresh.length > 0 ? <p><strong>{plural(t.importFound, read.fresh.length)}</strong></p> : <p>{t.importNothing}</p>}
            {read.knownCount > 0 && <p>{fill(t.importKnown, { n: read.knownCount })}</p>}
          </Section>
          {read.problems.length > 0 && (
            <Section title={t.importProblems}>
              <ul class="import-problems">
                {read.problems.map((p) => (
                  <li key={p.line}><bdi>{fill(t.importLine, { n: p.line, text: p.text })}</bdi><br /><strong>{reason[p.type]}</strong></li>
                ))}
              </ul>
            </Section>
          )}
          {read.found.length > 0 && (
            <Notice tone="warning">
              <p>{read.blocking.length > 0 ? t.importBlocked : t.importWarnings}</p>
              <ul class="import-problems">
                {(read.blocking.length > 0 ? read.blocking : read.found).map((p) => <li key={p.type + p.cycleId}>{problemText(p, read.merged)}</li>)}
              </ul>
            </Notice>
          )}
          {read.after?.error && <Notice tone="warning">{texts(calendarStrings).problemOrder}</Notice>}
          {possible && (
            <Section title={texts(calendarStrings).changesTitle}>
              <Changes before={store.result.expected} after={read.after!.result.expected} />
            </Section>
          )}
        </div>
      )}
      {picking && (
        <LocationPicker value={place} recent={settings.recentLocations} onPick={(l) => { setPlace(l); setPicking(false); }} onClose={() => setPicking(false)} />
      )}
    </Page>
  );
}
