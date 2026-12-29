import { useStore } from '../../core/store.ts';
import { currentLang, fill, texts } from '../../i18n/index.ts';
import { resourcesStrings } from '../../i18n/strings/resources.ts';
import { CHECKLIST, CHECKLIST_APPROVED, countDone } from '../../logic/checklist.ts';
import { Button, Checkbox, Notice } from '../../ui/kit.tsx';
import { doneToast } from '../calendar/actions.tsx';
import { Group } from './Group.tsx';

const ALL = CHECKLIST.flatMap((g) => g.items);

export function Checklist() {
  const store = useStore();
  const t = texts(resourcesStrings);
  const lang = currentLang();
  const { checklistDone } = store.data;
  const done = countDone(ALL, checklistDone);
  const progress = fill(t.progress, { done, total: ALL.length });

  const tick = (id: string, on: boolean): void =>
    store.update((d) => { d.checklistDone = [...d.checklistDone.filter((x) => x !== id), ...(on ? [id] : [])]; });
  const reset = (): void => {
    store.record('resetChecklist', (d) => { d.checklistDone = []; });
    doneToast(t.resetDone);
  };
  return (
    <>
      <h2>{t.checklistTitle}</h2>
      {!CHECKLIST_APPROVED && <Notice tone="warning">{t.notApproved}</Notice>}
      <div class="progress">
        <p>{done === ALL.length ? t.allDone : progress}</p>
        <progress value={done} max={ALL.length} aria-label={progress} />
      </div>
      <div class="rows">
        {CHECKLIST.map((g, i) => (
          <Group key={g.id} title={g.title[lang]} count={fill(t.groupProgress, { done: countDone(g.items, checklistDone), total: g.items.length })} open={i === 0}>
            <ul class="checklist">
              {g.items.map((item) => {
                const on = checklistDone.includes(item.id);
                return (
                  <li key={item.id} class={on ? 'is-done' : ''}>
                    <Checkbox label={item.text[lang]} checked={on} onChange={(x) => tick(item.id, x)} />
                  </li>
                );
              })}
            </ul>
          </Group>
        ))}
      </div>
      <div class="button-row"><Button icon="undo" disabled={done === 0} onClick={reset}>{t.reset}</Button></div>
    </>
  );
}
