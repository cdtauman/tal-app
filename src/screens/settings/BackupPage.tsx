import { useEffect, useRef, useState } from 'preact/hooks';
import { isoFromDay, localMoment } from '../../../engine/src/index.ts';
import type { AppData } from '../../core/model.ts';
import { NotABackupError, useStore } from '../../core/store.ts';
import { civilDateShort, isoText } from '../../i18n/dates.ts';
import { texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { settingsStrings } from '../../i18n/strings/settings.ts';
import { Button, confirmAction, Field, Notice, Page, revealError, Section, toast } from '../../ui/kit.tsx';
import { SecretForm } from './SecretForm.tsx';

export function BackupPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const t = texts(settingsStrings);
  const [failed, setFailed] = useState(false);

  const make = async (passphrase: string): Promise<void> => {
    setFailed(false);
    const text = await store.exportBackup(passphrase);
    const today = isoFromDay(localMoment(Date.now(), store.settings.location.tz).day);
    try {
      await store.platform.shareFile(`tal-backup-${today}.json`, 'application/json', text, true);
      toast(t.exported, { label: texts(common).close, run: () => undefined });
    } catch {
      // The share sheet was closed, or the file could not be written.
      setFailed(true);
      revealError();
    }
  };
  return (
    <Page title={t.backup} onBack={onBack}>
      <Section title={t.exportTitle} hint={t.exportHint}>
        <SecretForm kind="passphrase" submit={t.exportButton} onSubmit={make} />
        {failed && <Notice tone="warning" alert>{t.exportCancelled}</Notice>}
      </Section>
      <Section title={t.restoreTitle} hint={t.restoreHint}>
        <RestoreBackup askFirst onRestored={onBack} />
      </Section>
    </Page>
  );
}

interface Opened {
  data: AppData;
  createdAt: string;
}

/** Choosing a file, opening it with its password, and a look at what it holds before anything is replaced. */
export function RestoreBackup({ askFirst, onRestored }: { askFirst: boolean; onRestored: () => void }) {
  const store = useStore();
  const t = texts(settingsStrings);
  // In the store, because the app may lock while the file is being chosen (see `Store.picked`).
  const picked = store.picked?.for === 'backup' ? store.picked : null;
  const file = picked?.text ?? null;
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState<Opened | null>(null);

  const form = useRef<HTMLFormElement>(null);

  useEffect(() => () => store.dropPicked(), []);
  useEffect(() => {
    if (!picked) return;
    setOpened(null);
    setPassphrase('');
    setError(picked.text === null ? t.notBackup : '');
    if (picked.text === null) revealError();
    // After unlocking, the page opens again from its top, and the password is what comes next.
    else form.current?.scrollIntoView({ block: 'center' });
  }, [picked]);
  const open = async (e: Event): Promise<void> => {
    e.preventDefault();
    if (file === null) return;
    setBusy(true);
    setError('');
    try {
      const data = await store.readBackup(file, passphrase);
      const known: boolean = data.version === 1 && Array.isArray(data.cycles) && typeof data.settings === 'object';
      if (known) setOpened({ data, createdAt: (JSON.parse(file) as { createdAt: string }).createdAt });
      else {
        setError(t.otherVersion);
        revealError();
      }
    } catch (x) {
      if (x instanceof NotABackupError) store.dropPicked();
      setError(x instanceof NotABackupError ? t.notBackup : t.wrongPassphrase);
      revealError();
    } finally {
      setBusy(false);
    }
  };
  const restore = async (): Promise<void> => {
    if (!opened) return;
    const sure = !askFirst || await confirmAction({
      title: t.restoreConfirmTitle, body: <p>{t.restoreConfirmBody}</p>, confirm: t.restoreButton, danger: true,
    });
    if (!sure) return;
    store.applyBackup({ ...opened.data, welcomed: true });
    toast(texts(settingsStrings).restored);
    onRestored();
  };

  return (
    <div class="stack">
      <Button onClick={() => { setError(''); void store.pickFile('backup', '.json,application/json'); }}>{t.chooseFile}</Button>
      {error && <Notice tone="warning" alert>{error}</Notice>}
      {file !== null && !opened && (
        <form class="form" ref={form} onSubmit={(e) => void open(e)}>
          <Field
            label={t.passphrase} hint={t.fileChosen} type="password" autocomplete="off" dir="ltr" value={passphrase}
            onInput={(e) => setPassphrase(e.currentTarget.value)}
          />
          <Button kind="primary" type="submit" disabled={busy || passphrase === ''}>{busy ? t.working : t.openFile}</Button>
        </form>
      )}
      {opened && (
        <>
          <BackupPreview {...opened} />
          <Button kind="primary" onClick={() => void restore()}>{t.restoreButton}</Button>
        </>
      )}
    </div>
  );
}

function BackupPreview({ data, createdAt }: Opened) {
  const { tz } = useStore().settings.location;
  const t = texts(settingsStrings);
  const first = data.cycles[0];
  const last = data.cycles[data.cycles.length - 1];
  const created = Date.parse(createdAt);
  return (
    <div class="card">
      <h3>{t.previewTitle}</h3>
      <dl class="facts">
        {!Number.isNaN(created) && (
          <div><dt>{t.previewCreated}</dt><dd>{civilDateShort(localMoment(created, tz).day)}</dd></div>
        )}
        <div><dt>{t.previewSightings}</dt><dd>{data.cycles.length}</dd></div>
        <div>
          <dt>{t.previewRange}</dt>
          <dd>{first && last ? `${isoText(first.date)} – ${isoText(last.date)}` : t.previewNothing}</dd>
        </div>
        <div><dt>{t.previewNotes}</dt><dd>{data.notes?.length ?? 0}</dd></div>
      </dl>
    </div>
  );
}
