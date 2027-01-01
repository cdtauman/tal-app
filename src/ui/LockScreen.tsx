import { useEffect, useRef, useState } from 'preact/hooks';
import { getStore, useStore } from '../core/store.ts';
import { WrongCodeError } from '../core/vault.ts';
import { texts } from '../i18n/index.ts';
import { appStrings } from '../i18n/strings/app.ts';
import { common } from '../i18n/strings/common.ts';
import { Icon } from './icons.tsx';
import { Button, confirmAction, Field, toast } from './kit.tsx';

/** Deletes everything, and says so when it did not work: she must not go on thinking that the records are gone. */
export async function eraseAll(): Promise<boolean> {
  try {
    await getStore().eraseAll();
    return true;
  } catch (e) {
    console.error(e);
    toast(texts(appStrings).eraseFailed);
    return false;
  }
}

async function eraseAfterAsking(): Promise<void> {
  const t = texts(appStrings);
  if (await confirmAction({ title: t.forgotTitle, body: <p>{t.forgotBody}</p>, confirm: t.eraseAndStart, danger: true })) {
    await eraseAll();
  }
}

export function LockScreen() {
  const store = useStore();
  const t = texts(appStrings);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const fingerprint = async (): Promise<void> => {
    try {
      await store.unlockWithBiometric(t.fingerprintPrompt, texts(common).cancel);
    } catch {
      // Cancelled or failed: the code field is still there.
    }
  };
  useEffect(() => {
    if (store.vault.hasBiometric) void fingerprint();
  }, []);

  const submit = async (e: Event): Promise<void> => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await store.unlock(code);
    } catch (x) {
      setError(x instanceof WrongCodeError ? t.wrongCode : t.damagedTitle);
      setCode('');
    } finally {
      setBusy(false);
    }
  };
  const form = useRef<HTMLFormElement>(null);
  // With a fingerprint the phone asks for that first.
  useEffect(() => {
    if (!store.vault.hasBiometric) form.current?.querySelector('input')?.focus();
  }, []);
  return (
    <main class="gate">
      <Icon name="drop" size={44} />
      <h1>{t.unlockTitle}</h1>
      <form onSubmit={submit} ref={form}>
        <Field
          label={t.code} type="password" inputMode="numeric" autocomplete="off" value={code} error={error}
          onInput={(e) => setCode(e.currentTarget.value)}
        />
        <Button kind="primary" type="submit" disabled={busy || code.length === 0}>{t.unlock}</Button>
      </form>
      {store.vault.hasBiometric && <Button onClick={() => void fingerprint()}>{t.useFingerprint}</Button>}
      <Button kind="plain" onClick={() => void eraseAfterAsking()}>{t.forgot}</Button>
    </main>
  );
}

/** The phone did not give the file. Deleting is not offered here: the records are most likely whole. */
export function UnreadableScreen() {
  const store = useStore();
  const t = texts(appStrings);
  const [busy, setBusy] = useState(false);
  const again = async (): Promise<void> => {
    setBusy(true);
    await store.start();
    setBusy(false);
  };
  return (
    <main class="gate">
      <h1>{t.unreadableTitle}</h1>
      <p>{t.unreadableBody}</p>
      <Button kind="primary" disabled={busy} onClick={() => void again()}>{t.tryAgain}</Button>
    </main>
  );
}

export function DamagedScreen() {
  const t = texts(appStrings);
  return (
    <main class="gate">
      <h1>{t.damagedTitle}</h1>
      <p>{t.damagedBody}</p>
      <Button kind="primary" onClick={() => window.location.reload()}>{t.tryAgain}</Button>
      <Button kind="plain" onClick={() => void eraseAfterAsking()}>{t.eraseAndStart}</Button>
    </main>
  );
}
