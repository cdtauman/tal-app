import { useStore } from '../../core/store.ts';
import { texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { undoText } from '../../logic/undoText.ts';
import { Button, confirmAction, Row, Sheet, toast } from '../../ui/kit.tsx';
import { goTo } from '../../ui/nav.ts';

export type MenuTarget = 'goTo' | 'note' | 'custom' | 'undo' | 'send' | 'print' | 'minhag';

export function ActionsMenu({ onChoose, onClose, onEarly }: {
  onChoose: (target: MenuTarget) => void; onClose: () => void;
  /** Present only while a hefsek before the customary day can be asked for. */
  onEarly?: () => void;
}) {
  const store = useStore();
  const t = texts(calendarStrings);
  const { manualMode, minhagPending, calendar } = store.settings;
  const last = store.undoSteps[store.undoSteps.length - 1];
  const manual = async (): Promise<void> => {
    // There is nothing to calculate by until a custom is chosen.
    if (minhagPending) return onChoose('minhag');
    onClose();
    if (!manualMode && !(await confirmAction({ title: t.manualTitle, body: <p>{t.manualBody}</p>, confirm: t.manualConfirm }))) return;
    store.updateSettings({ manualMode: !manualMode });
  };
  return (
    <Sheet title={t.menu} onClose={onClose}>
      <div class="rows">
        <Row icon="undo" title={t.menuUndo} value={last ? undoText(last) : t.undoNone} onClick={() => onChoose('undo')} />
        <Row icon="pencil" title={t.noteNew} onClick={() => onChoose('note')} />
        <Row icon="list" title={t.menuNotes} onClick={() => { onClose(); goTo('vestot', 'notes'); }} />
        <Row icon="plus" title={t.customNew} onClick={() => onChoose('custom')} />
        {onEarly && <Row icon="plus" title={t.earlyLink} onClick={() => { onClose(); onEarly(); }} />}
      </div>
      <div class="rows">
        <Row icon="search" title={t.menuGoTo} onClick={() => onChoose('goTo')} />
        <Row
          icon="calendar" title={calendar === 'civil' ? t.menuToHebrew : t.menuToCivil}
          onClick={() => { onClose(); store.updateSettings({ calendar: calendar === 'civil' ? 'hebrew' : 'civil' }); }}
        />
        <Row icon="mail" title={t.menuSend} onClick={() => onChoose('send')} />
        <Row icon="print" title={t.menuPrint} onClick={() => onChoose('print')} />
        <Row icon="settings" title={minhagPending ? t.chooseMinhag : manualMode ? t.menuManualOff : t.menuManualOn} onClick={() => void manual()} />
      </div>
    </Sheet>
  );
}

export function UndoSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const t = texts(calendarStrings);
  const steps = [...store.undoSteps].reverse();
  return (
    <Sheet
      title={t.undoTitle} onClose={onClose}
      footer={<Button kind="primary" icon="undo" disabled={steps.length === 0} onClick={() => { store.undo(); toast(t.undone); }}>{t.undoLast}</Button>}
    >
      {steps.length === 0 ? <p>{t.undoNone}</p> : (
        <>
          <p class="hint">{t.undoHint}</p>
          <ol class="undo-list">{steps.map((s, i) => <li key={s.at + i} class={i === 0 ? 'is-next' : ''}>{undoText(s)}</li>)}</ol>
        </>
      )}
    </Sheet>
  );
}
