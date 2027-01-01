import { useStore } from '../core/store.ts';
import { todayHere } from '../logic/calendar.ts';
import { immersionNotes } from '../logic/immersionNotes.ts';
import { Notice } from './kit.tsx';

/** Shown wherever the date of the immersion is given, or would have been. */
export function ImmersionNotes() {
  const { data, result } = useStore();
  const notes = immersionNotes(data, result, todayHere(data));
  return notes.length === 0 ? null : <>{notes.map((text) => <Notice key={text} tone="warning">{text}</Notice>)}</>;
}
