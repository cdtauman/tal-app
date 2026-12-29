import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { WrongCodeError } from '../../core/vault.ts';
import { plural, texts } from '../../i18n/index.ts';
import { appStrings } from '../../i18n/strings/app.ts';
import { common } from '../../i18n/strings/common.ts';
import { settingsStrings } from '../../i18n/strings/settings.ts';
import { Button, Choice, Field, Notice, Page, revealError, Section, Sheet, toast, Toggle } from '../../ui/kit.tsx';
import { SecretForm } from './SecretForm.tsx';

const DELAYS: readonly Settings['lockAfterMinutes'][] = [0, 1, 5, 15];

export function PrivacyPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const { vault, platform, settings } = store;
  const t = texts(settingsStrings);
  const [open, setOpen] = useState<'set' | 'change' | 'remove' | null>(null);
  const [canUseFinger, setCanUseFinger] = useState(false);
  const [neutral, setNeutral] = useState<boolean | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    platform.biometricAvailable().then(setCanUseFinger, () => setCanUseFinger(false));
    platform.neutralIcon().then(setNeutral, () => setNeutral(null));
  }, []);

  /** The lock button in the header follows the vault, which does not announce its own changes. */
  const announce = (): void => store.updateSettings({});

  const saveCode = async (code: string): Promise<void> => {
    const lostFinger = vault.hasBiometric;
    await vault.setCode(code);
    announce();
    setOpen(null);
    toast(lostFinger ? t.codeChangedFingerprint : t.codeSaved);
  };
  const removeCode = async (): Promise<void> => {
    await vault.setCode(null);
    announce();
    setOpen(null);
    toast(t.codeRemoved);
  };
  const attempt = async (run: () => Promise<void>): Promise<void> => {
    setError('');
    try {
      await run();
    } catch (e) {
      console.error(e);
      setError(t.failed);
      revealError();
    }
  };
  const setFinger = (on: boolean): Promise<void> => attempt(async () => {
    try {
      await vault.setBiometric(on, t.fingerprintPrompt);
    } finally {
      announce();
    }
  });
  const setIcon = (on: boolean): Promise<void> => attempt(async () => {
    if (await platform.setNeutralIcon(on)) setNeutral(on);
  });

  return (
    <Page title={t.privacy} onBack={onBack}>
      {error && <Notice tone="warning" alert>{error}</Notice>}
      <Section title={t.codeSection} hint={t.codeWhy}>
        {vault.hasCode ? (
          <div class="button-row">
            <Button onClick={() => setOpen('change')}>{t.changeCode}</Button>
            <Button onClick={() => setOpen('remove')}>{t.removeCode}</Button>
          </div>
        ) : (
          <Button kind="primary" icon="lock" onClick={() => setOpen('set')}>{t.setCode}</Button>
        )}
      </Section>
      {canUseFinger && (
        <Section>
          <div class="rows">
            <Toggle
              label={t.fingerprint} hint={vault.hasCode ? t.fingerprintHint : t.fingerprintNeedsCode} disabled={!vault.hasCode}
              checked={vault.hasBiometric} onChange={(on) => void setFinger(on)}
            />
          </div>
        </Section>
      )}
      {vault.hasCode && (
        <Choice
          label={t.lockDelay} value={settings.lockAfterMinutes} onChange={(lockAfterMinutes) => store.updateSettings({ lockAfterMinutes })}
          options={DELAYS.map((n) => ({ value: n, label: n === 0 ? t.delayNow : plural(t.delayMinutes, n) }))}
        />
      )}
      <Section>
        <div class="rows">
          <Toggle
            label={t.hideRecents} hint={t.hideRecentsHint} checked={settings.hideInRecents}
            onChange={(hideInRecents) => store.updateSettings({ hideInRecents })}
          />
          {neutral !== null && (
            <Toggle label={t.neutralIcon} hint={t.neutralIconHint} checked={neutral} onChange={(on) => void setIcon(on)} />
          )}
        </div>
      </Section>
      {open === 'set' && (
        <Sheet title={t.setCode} onClose={() => setOpen(null)}>
          <SecretForm kind="code" submit={texts(common).save} onSubmit={saveCode} />
        </Sheet>
      )}
      {open === 'change' && (
        <Sheet title={t.changeCode} onClose={() => setOpen(null)}>
          <AskCode check={(code) => vault.unlockWithCode(code)}>
            <SecretForm kind="code" submit={texts(common).save} onSubmit={saveCode} />
          </AskCode>
        </Sheet>
      )}
      {open === 'remove' && (
        <Sheet title={t.removeCode} onClose={() => setOpen(null)}>
          <AskCode check={async (code) => {
            await vault.unlockWithCode(code);
            await removeCode();
          }} submit={t.removeCode} />
        </Sheet>
      )}
    </Page>
  );
}

/** Asks for the present code, so that an open phone is not enough to change the lock. */
function AskCode({ check, submit, children }: {
  check: (code: string) => Promise<void>; submit?: string; children?: preact.ComponentChildren;
}) {
  const t = texts(settingsStrings);
  const [code, setCode] = useState('');
  const [state, setState] = useState<'ask' | 'busy' | 'passed'>('ask');
  const [error, setError] = useState('');
  if (state === 'passed') return <>{children}</>;
  const send = async (e: Event): Promise<void> => {
    e.preventDefault();
    setState('busy');
    setError('');
    try {
      await check(code);
      setState('passed');
    } catch (x) {
      setError(x instanceof WrongCodeError ? texts(appStrings).wrongCode : t.failed);
      setCode('');
      setState('ask');
    }
  };
  return (
    <form class="form" onSubmit={(e) => void send(e)}>
      <Field
        label={t.currentCode} type="password" inputMode="numeric" autocomplete="off" dir="ltr" value={code} data-autofocus
        onInput={(e) => setCode(e.currentTarget.value)} {...(error ? { error } : {})}
      />
      <Button kind="primary" type="submit" disabled={state === 'busy' || code === ''}>
        {state === 'busy' ? t.working : (submit ?? texts(common).continue)}
      </Button>
    </form>
  );
}
