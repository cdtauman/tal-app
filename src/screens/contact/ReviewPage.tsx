/** The last stop before anything leaves the app: to whom, what range, and every word of it. */
import { useState } from 'preact/hooks';
import { getStore } from '../../core/store.ts';
import { texts } from '../../i18n/index.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { Button, Notice, Page, revealError, toast } from '../../ui/kit.tsx';

export interface Outgoing {
  /** Null when it goes out by sharing or copying. */
  to: string | null;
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

/** Shares or saves something, and says so when it did not work. Closing the share sheet is not a failure. */
async function share(run: () => Promise<void>): Promise<boolean> {
  try {
    await run();
    return true;
  } catch (e) {
    if (!/cancel|abort/i.test(e instanceof Error ? e.message : String(e))) toast(texts(contactStrings).exportFailed);
    return false;
  }
}

export const shareText = (name: string, mime: string, content: string): Promise<boolean> =>
  share(() => getStore().platform.shareFile(name, mime, content));

export function ReviewPage({ message, onBack, onDone }: { message: Outgoing; onBack: () => void; onDone: () => void }) {
  const t = texts(contactStrings);
  const [noApp, setNoApp] = useState(false);
  const { to } = message;
  const open = async (address: string): Promise<void> => {
    try {
      await getStore().platform.composeMail(address, message.subject, message.body);
      onDone();
    } catch {
      setNoApp(true);
      revealError();
    }
  };
  const whole = [message.subject, message.body].filter(Boolean).join('\n\n');
  const sendMessage = (): void => void share(() => getStore().platform.shareMessage(whole));
  return (
    <Page
      title={t.reviewTitle} onBack={onBack}
      footer={to
        ? <Button kind="primary" icon="mail" onClick={() => void open(to)}>{t.openMail}</Button>
        : <Button kind="primary" icon="share" onClick={sendMessage}>{t.share}</Button>}
    >
      <Notice>{to ? t.reviewHint : t.reviewHintShare}</Notice>
      {noApp && <Notice tone="warning" alert>{t.noMailApp}</Notice>}
      <dl class="facts review-facts">
        {to && <div><dt>{t.reviewTo}</dt><dd>{message.toName && <>{message.toName} </>}<bdi>{to}</bdi></dd></div>}
        <div><dt>{t.reviewRange}</dt><dd>{message.range ?? t.reviewNone}</dd></div>
        {message.subject && <div><dt>{t.subject}</dt><dd>{message.subject}</dd></div>}
      </dl>
      <section class="section">
        <h2>{t.reviewText}</h2>
        <p class="message-text" dir="auto">{message.body}</p>
      </section>
      <div class="button-row">
        {to && <Button icon="share" onClick={sendMessage}>{t.share}</Button>}
        <Button icon="share" onClick={() => void shareText('tal.txt', 'text/plain', `${whole}\n`)}>{t.shareFile}</Button>
        <Button onClick={() => void copyText(whole)}>{t.copy}</Button>
      </div>
    </Page>
  );
}
