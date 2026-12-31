/** Opens the form for a rabbi from anywhere in the app, with the text already in it. */
import { useEffect, useState } from 'preact/hooks';
import { dayFromIso } from '../../../engine/src/index.ts';
import type { Observation } from '../../core/model.ts';
import { hebrewOfDay, isoText } from '../../i18n/dates.ts';
import { observationName } from '../vestot/ObservationEditor.tsx';
import { MessagePage } from './MessagePage.tsx';

interface Start {
  subject: string;
  body: string;
}

let show: ((start: Start) => void) | null = null;

export const askRabbi = (start: Start = { subject: '', body: '' }): void => show?.(start);

/** What was recorded, as a message. The hour is there because the answer may depend on it. */
export function askAbout(o: Observation): void {
  const name = observationName(o.type);
  const when = [isoText(o.date), hebrewOfDay(dayFromIso(o.date)), o.time].filter(Boolean).join(', ');
  askRabbi({ subject: name, body: [`${name}: ${when}`, o.text].filter(Boolean).join('\n') });
}

/** Mounted once, above the tabs. */
export function AskRabbiHost() {
  const [start, setStart] = useState<Start | null>(null);
  useEffect(() => {
    show = setStart;
    return () => { show = null; };
  }, []);
  return start && <MessagePage kind="rabbi" start={start} onBack={() => setStart(null)} />;
}
