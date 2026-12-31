/** The first run: a few short steps before the calendar opens. Nothing is saved as "done" until the last one. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { todayIn, type GeoLocation } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import { renamed } from '../../data/cities.ts';
import { civilDateNoYear, weekdayText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { minhagStrings } from '../../i18n/strings/minhag.ts';
import { settingsStrings } from '../../i18n/strings/settings.ts';
import { setupStrings } from '../../i18n/strings/setup.ts';
import { defaultWord } from '../../logic/reminders.ts';
import { Button, Checkbox, Empty, Notice, Row } from '../../ui/kit.tsx';
import { pushOverlay } from '../../ui/overlay.ts';
import { RestoreBackup } from '../settings/BackupPage.tsx';
import { PlaceCard, withRecent } from '../settings/LocationPage.tsx';
import { LocationPicker } from '../settings/LocationPicker.tsx';
import { MinhagPicker, MinhagSummary } from '../settings/MinhagPicker.tsx';
import { isComplete, type MinhagDraft } from '../settings/minhagText.ts';
import { SecretForm } from '../settings/SecretForm.tsx';
import { LanguageChoice } from '../settings/SmallPages.tsx';

const STEPS = ['language', 'notice', 'start', 'place', 'custom', 'reminders', 'lock'] as const;

export function SetupScreen() {
  const store = useStore();
  const lang = store.settings.language;
  const t = texts(setupStrings);
  const c = texts(common);
  const [at, setAt] = useState(0);
  const [understood, setUnderstood] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [place, setPlace] = useState<GeoLocation | null>(null);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<MinhagDraft>({ minhag: null, rules: {} });
  const [later, setLater] = useState(false);
  const [remind, setRemind] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = STEPS[at]!;
  const here = place && renamed(place, lang);

  const next = (): void => setAt((n) => Math.min(n + 1, STEPS.length - 1));
  const back = (): void => (restoring ? setRestoring(false) : setAt((n) => Math.max(n - 1, 0)));
  useEffect(() => {
    window.scrollTo(0, 0);
    if (at > 0) heading.current?.focus();
    return at > 0 ? pushOverlay(back) : undefined;
  }, [at, restoring]);

  const finish = (): void => {
    if (!here || !(later || isComplete(draft))) return;
    store.update((d) => {
      d.settings.location = here;
      d.settings.recentLocations = withRecent(here, []);
      if (!later && isComplete(draft)) {
        d.settings.minhag = draft.minhag;
        d.settings.rules = draft.rules;
      } else {
        d.settings.minhagPending = true;
        d.settings.manualMode = true;
      }
      if (remind) Object.assign(d.settings.reminders, { hefsek: true, checks: true, immersion: true, onot: true });
      d.welcomed = true;
    });
  };
  const answer = (yes: boolean): void => {
    setRemind(yes);
    // The phone asks for its own permission, whose answer changes nothing here: the settings show it.
    if (yes) void store.platform.reminderPermission(true).catch(() => undefined);
    next();
  };
  const sample = todayIn(here?.tz ?? 'UTC') + 7;
  const sampleDate = `${weekdayText(sample, lang)}, ${civilDateNoYear(sample, lang)}.`;
  const forward = (ready: boolean): ComponentChildren => <Button kind="primary" disabled={!ready} onClick={next}>{c.continue}</Button>;

  const views: Record<(typeof STEPS)[number], { title: string; body: ComponentChildren; foot: ComponentChildren }> = {
    language: { title: t.languageTitle, body: <LanguageChoice label={texts(settingsStrings).language} labelHidden />, foot: forward(true) },
    notice: {
      title: t.noticeTitle,
      body: (
        <>
          <Notice tone="warning"><p><strong>{c.testNoticeTitle}</strong></p><p>{c.testNotice}</p></Notice>
          <p>{t.noticeRabbi}</p>
          <p>{t.noticePrivacy}</p>
          <div class="rows"><Checkbox label={t.acknowledge} checked={understood} onChange={setUnderstood} /></div>
        </>
      ),
      foot: forward(understood),
    },
    start: {
      title: restoring ? t.startRestore : t.startTitle,
      body: restoring ? (
        <RestoreBackup askFirst={false} onRestored={() => undefined} />
      ) : (
        <div class="rows">
          <Row title={t.startNew} value={t.startNewHint} onClick={next} />
          <Row title={t.startRestore} value={t.startRestoreHint} onClick={() => setRestoring(true)} />
        </div>
      ),
      foot: null,
    },
    place: {
      title: t.placeTitle,
      body: (
        <>
          <p>{t.placeHint}</p>
          {here ? <PlaceCard place={here} /> : <Empty>{t.placeNone}</Empty>}
          <Button icon="pin" onClick={() => setPicking(true)}>{here ? t.placeChange : t.placeChoose}</Button>
          {picking && (
            <LocationPicker
              value={here} recent={[]} onClose={() => setPicking(false)}
              onPick={(l) => {
                setPlace(l);
                setPicking(false);
              }}
            />
          )}
        </>
      ),
      foot: forward(here !== null),
    },
    custom: {
      title: t.customTitle,
      body: (
        <>
          <p>{t.customHint}</p>
          {/* First, and always there: whoever does not know has to find it also after looking around. */}
          <div class="rows"><Row title={t.customLater} value={t.customLaterHint} onClick={() => { setLater(true); setDraft({ minhag: null, rules: {} }); next(); }} /></div>
          <MinhagPicker draft={draft} saved={null} onChange={setDraft} />
          <MinhagSummary draft={draft} />
          {!isComplete(draft) && (
            <p class="hint">{draft.minhag ? texts(minhagStrings).valuesMissing : texts(minhagStrings).chooseFirst}</p>
          )}
        </>
      ),
      foot: <Button kind="primary" disabled={!isComplete(draft)} onClick={() => { setLater(false); next(); }}>{c.continue}</Button>,
    },
    reminders: {
      title: t.remindTitle,
      body: (
        <>
          <p>{t.remindBody}</p>
          <p class="hint">{t.remindSample}</p>
          <ul class="plan"><li><strong>{defaultWord('immersion', lang)}</strong><span>{sampleDate}</span></li></ul>
        </>
      ),
      foot: (
        <>
          <Button onClick={() => answer(false)}>{t.remindNo}</Button>
          <Button kind="primary" onClick={() => answer(true)}>{t.remindYes}</Button>
        </>
      ),
    },
    lock: {
      title: t.lockTitle,
      body: (
        <>
          <p>{t.lockHint}</p>
          <SecretForm
            kind="code" submit={t.lockSave}
            onSubmit={async (code) => {
              await store.vault.setCode(code);
              finish();
            }}
          />
        </>
      ),
      foot: <Button onClick={finish}>{t.lockSkip}</Button>,
    },
  };
  const view = views[step];
  return (
    <main class="setup">
      {/* What the app is, before the first question. */}
      {step === 'language' && (
        <div class="setup-intro">
          <p class="setup-name">{c.appName}</p>
          <p><strong>{t.introWhat}</strong></p>
          <p class="hint">{t.introPrivacy}</p>
        </div>
      )}
      <header class="setup-head">
        <p class="hint">{fill(t.step, { n: at + 1, total: STEPS.length })}</p>
        <h1 tabIndex={-1} ref={heading}>{view.title}</h1>
      </header>
      <div class="setup-body">{view.body}</div>
      <footer class="setup-foot">
        {at > 0 && <Button onClick={back}>{c.back}</Button>}
        {view.foot}
      </footer>
    </main>
  );
}
