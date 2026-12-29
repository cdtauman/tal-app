/** What sits above every tab: the lock button and the line saying that the app is still being tested. */
import { useState } from 'preact/hooks';
import { useStore } from '../core/store.ts';
import { texts } from '../i18n/index.ts';
import { appStrings } from '../i18n/strings/app.ts';
import { common } from '../i18n/strings/common.ts';
import { Icon } from './icons.tsx';
import { Button, IconButton, Sheet } from './kit.tsx';

/** Set to true only after a rabbi has approved the calculations and the customs. */
export const RABBI_APPROVED = false;

export function LockButton() {
  const store = useStore();
  return store.vault.hasCode ? <IconButton icon="lock" label={texts(appStrings).lockNow} onClick={() => store.lock()} /> : null;
}

export function TestingBar() {
  const [open, setOpen] = useState(false);
  const c = texts(common);
  if (RABBI_APPROVED) return null;
  return (
    <>
      <button type="button" class="testing" onClick={() => setOpen(true)}>
        <Icon name="info" size={15} />
        <span>{c.testNoticeShort}</span>
      </button>
      {open && (
        <Sheet title={c.testNoticeTitle} onClose={() => setOpen(false)} footer={<Button kind="primary" onClick={() => setOpen(false)}>{c.close}</Button>}>
          <p>{c.testNotice}</p>
        </Sheet>
      )}
    </>
  );
}
