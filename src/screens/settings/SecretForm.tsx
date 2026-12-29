/** Typing a new secret twice: the lock code, or the password of a backup. */
import { useState } from 'preact/hooks';
import { texts } from '../../i18n/index.ts';
import { settingsStrings } from '../../i18n/strings/settings.ts';
import { Button, Field, revealError } from '../../ui/kit.tsx';

export const isGoodCode = (code: string): boolean => /^[0-9]{4,12}$/.test(code);
export const isGoodPassphrase = (text: string): boolean => text.length >= 8;

export function SecretForm({ kind, submit, onSubmit }: {
  kind: 'code' | 'passphrase';
  submit: string;
  /** The form stays busy until this settles, and clears its fields after it succeeds. */
  onSubmit: (secret: string) => Promise<void>;
}) {
  const t = texts(settingsStrings);
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const code = kind === 'code';
  const good = code ? isGoodCode(first) : isGoodPassphrase(first);
  const field = {
    type: 'password', autocomplete: 'new-password', dir: 'ltr', ...(code ? { inputMode: 'numeric', maxLength: 12 } as const : {}),
  } as const;

  const send = async (e: Event): Promise<void> => {
    e.preventDefault();
    setChecked(true);
    if (busy) return;
    if (!good || first !== second) return revealError();
    setBusy(true);
    setFailed(false);
    try {
      await onSubmit(first);
      setFirst('');
      setSecond('');
      setChecked(false);
    } catch (x) {
      console.error(x);
      setFailed(true);
      revealError();
    } finally {
      setBusy(false);
    }
  };
  return (
    <form class="form" onSubmit={(e) => void send(e)}>
      <Field
        {...field} label={code ? t.newCode : t.passphrase} hint={code ? t.codeRule : t.passphraseRule} value={first}
        onInput={(e) => setFirst(e.currentTarget.value)} {...(checked && !good ? { error: code ? t.codeBad : t.passphraseBad } : {})}
      />
      <Field
        {...field} label={code ? t.repeatCode : t.passphraseAgain} value={second} onInput={(e) => setSecond(e.currentTarget.value)}
        {...(checked && good && first !== second ? { error: code ? t.codeMismatch : t.passphraseMismatch } : {})}
      />
      <p class="hint">{code ? t.codeWarning : t.passphraseWarning}</p>
      {failed && <p class="error" role="alert">{t.failed}</p>}
      <Button kind="primary" type="submit" disabled={busy}>{busy ? t.working : submit}</Button>
    </form>
  );
}
