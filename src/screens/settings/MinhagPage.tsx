import { useMemo, useState } from 'preact/hooks';
import { useStore } from '../../core/store.ts';
import { texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { locationStrings } from '../../i18n/strings/location.ts';
import { minhagStrings } from '../../i18n/strings/minhag.ts';
import { Changes, expectedWith } from '../../ui/Changes.tsx';
import { Button, confirmAction, Page, Section, toast } from '../../ui/kit.tsx';
import { MinhagPicker, MinhagSummary } from './MinhagPicker.tsx';
import { isComplete, sameRules, type MinhagDraft } from './minhagText.ts';

export function MinhagPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const { minhag, rules, manualMode } = store.settings;
  const t = texts(minhagStrings);
  const [draft, setDraft] = useState<MinhagDraft>(() => ({ minhag, rules: structuredClone(rules) }));

  const dirty = draft.minhag !== minhag || !sameRules(draft.rules, rules);
  const compare = isComplete(draft) && store.data.cycles.length > 0 && !sameRules(draft.rules, rules);
  const after = useMemo(() => (compare && isComplete(draft) ? expectedWith({ rules: draft.rules }) : []), [draft, compare]);

  const leave = async (): Promise<void> => {
    const l = texts(locationStrings);
    if (!dirty || await confirmAction({ title: l.leaveTitle, body: <p>{t.leaveBody}</p>, confirm: l.leave, cancel: l.stay })) onBack();
  };
  const save = (): void => {
    if (!isComplete(draft)) return;
    store.updateSettings({ minhag: draft.minhag, rules: draft.rules });
    toast(t.savedToast);
    onBack();
  };
  return (
    <Page
      title={t.title} onBack={() => void leave()}
      footer={<Button kind="primary" disabled={!dirty || !isComplete(draft)} onClick={save}>{texts(common).save}</Button>}
    >
      <Section><MinhagPicker draft={draft} saved={rules} onChange={setDraft} /></Section>
      <MinhagSummary draft={draft} />
      {compare && (
        <Section title={t.comparison}>
          {manualMode ? <p class="hint">{t.comparisonManual}</p> : <Changes before={store.result.expected} after={after} />}
        </Section>
      )}
    </Page>
  );
}
