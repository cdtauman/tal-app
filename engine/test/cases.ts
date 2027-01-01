/** Loads the observed results (2-מקרי-בדיקה.json) and turns them into engine input. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EngineEvent, GeoLocation, MinhagSettings, PatternAnswer, QuestionKind } from '../src/index.ts';

export interface RawEvent {
  type: 'sighting' | 'hefsek' | 'patternDecision';
  date?: string;
  time?: string;
  location?: string;
  question?: QuestionKind;
  pattern?: 'fixedInterval' | 'fixedHebrewDate' | 'fixedWeekday' | 'everyTwoMonths';
  answer?: PatternAnswer;
  earlyOverrideConfirmed?: boolean;
  birthOrMiscarriageSincePrevious?: boolean;
}
export interface RawCase {
  id: string;
  preset?: string;
  settings: MinhagSettings;
  events: RawEvent[];
  expected: { kind: string; orZarua: boolean; from: string; to: string }[];
}
export interface RawImmersion {
  sighting: string;
  time: string;
  hefsek: string;
  expectedEvening: string;
  reason: string;
}

const path = fileURLToPath(new URL('../rules/2-מקרי-בדיקה.json', import.meta.url));
const data = JSON.parse(readFileSync(path, 'utf8')) as {
  locations: Record<string, GeoLocation>;
  cases: RawCase[];
  immersionCases: RawImmersion[];
};

export const { locations, cases, immersionCases } = data;

const kindOf = (pattern: RawEvent['pattern']): string => (pattern === 'everyTwoMonths' ? 'everyFewMonths' : pattern!);

/** The recorded cases name only the kind of pattern; `resolveKey` finds the full key of the open question. */
export function toEvents(raw: RawEvent[], resolveKey: (before: EngineEvent[], q: QuestionKind, kind: string) => string): EngineEvent[] {
  const out: EngineEvent[] = [];
  raw.forEach((e, i) => {
    const id = `e${i}`;
    if (e.type === 'sighting') {
      out.push({
        type: 'sighting', id, date: e.date!, time: e.time!, location: locations[e.location!]!,
        ...(e.birthOrMiscarriageSincePrevious ? { birthOrMiscarriageSincePrevious: true } : {}),
      });
    } else if (e.type === 'hefsek') {
      out.push({ type: 'hefsek', id, date: e.date!, ...(e.earlyOverrideConfirmed ? { earlyOverrideConfirmed: true } : {}) });
    } else {
      const pattern = resolveKey(out, e.question!, kindOf(e.pattern));
      out.push({ type: 'patternDecision', id, question: e.question!, pattern, answer: e.answer! });
    }
  });
  return out;
}
