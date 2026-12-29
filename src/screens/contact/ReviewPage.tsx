/** The last stop before anything leaves the app: to whom, what range, and every word of it. */
import { useState } from 'preact/hooks';
import { getStore } from '../../core/store.ts';
import { texts } from '../../i18n/index.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { Button, Notice, Page, revealError, toast } from '../../ui/kit.tsx';

export interface Outgoing {
  to: string;
  /** Shown beside the address when it is a saved contact. */
  toName?: string;
  subject: string;
  body: string;
  /** The dates and number of sightings, or null when no history is included. */
  range: string | null;
}

export async function copyText(text: string): Promise<void> {
  const t = texts(contactStrings);
  try {
    await navigator.clipboard.writeText(text);
    toast(t.copied);
  } catch {
    toast(t.exportFailed);
  }
}

/** Shares or saves a file, and says so when it did not work. Closing the share sheet is not a failure. */
export async function shareText(name: string, mime: string, content: string): Promise<boolean> {
  try {
    await getStore().platform.shareFile(name, mime, content);
    return true;
  } catch (e) {
    if (!/cancel/i.test(e instanceof Error ? e.message : String(e))) toast(texts(contactStrings).exportFailed);
    return false;
  }
}

export function ReviewPage({ message, onBack, onDone }: { message: Outgoing; onBack: () => void; onDone: () => void }) {
  const t = texts(contactStrings);
  const [noApp, setNoApp] = useState(false);
  const open = async (): Promise<void> => {
    try {
      await getStore().platform.composeMail(message.to, message.subject, message.body);
      onDone();
    } catch {
      setNoApp(true);
      revealError();
    }
  };
  const whole = [message.subject, message.body].filter(Boolean).join('\n\n');
  return (
    <Page
      title={t.reviewTitle} onBack={onBack}
      footer={<Button kind="primary" icon="mail" onClick={() => void open()}>{t.openMail}</Button>}
    >
      <Notice>{t.reviewHint}</Notice>
      {noApp && <Notice tone="warning" alert>{t.noMailApp}</Notice>}
      <dl class="facts review-facts">
        <div><dt>{t.reviewTo}</dt><dd>{message.toName && <>{message.toName} </>}<bdi>{message.to}</bdi></dd></div>
        <div><dt>{t.reviewRange}</dt><dd>{message.range ?? t.reviewNone}</dd></div>
        {message.subject && <div><dt>{t.subject}</dt><dd>{message.subject}</dd></div>}
      </dl>
      <section class="section">
        <h2>{t.reviewText}</h2>
        <p class="message-text" dir="auto">{message.body}</p>
      </section>
      <div class="button-row">
        <Button icon="share" onClick={() => void shareText('tal.txt', 'text/plain', `${whole}\n`)}>{t.shareFile}</Button>
        <Button onClick={() => void copyText(whole)}>{t.copy}</Button>
      </div>
    </Page>
  );
}
