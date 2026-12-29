/** All 70 observed cases and the 7 immersion cases, to the minute. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compute, dayFromIso, instantFromLocal, isoFromDay, minutesFromTime, type EngineEvent, type QuestionKind } from '../src/index.ts';
import { cases, immersionCases, locations, toEvents, type RawCase } from './cases.ts';

/** Finds the open question a recorded answer refers to. A recorded answer without a question is a failure. */
function resolver(c: RawCase) {
  return (before: EngineEvent[], question: QuestionKind, kind: string): string => {
    const open = compute(before, c.settings).questions;
    const match = open.find((q) => q.kind === question && q.pattern.kind === kind);
    assert.ok(match, `${c.id}: expected an open "${question}" question about ${kind}, found ${JSON.stringify(open)}`);
    return match.key;
  };
}

const wall = (text: string): number => dayFromIso(text.slice(0, 10)) * 1440 + minutesFromTime(text.slice(11));

test('the file holds the expected number of cases', () => {
  assert.equal(cases.length, 70);
  assert.equal(immersionCases.length, 7);
  assert.equal(cases.reduce((n, c) => n + c.expected.length, 0), 561);
});

for (const c of cases) {
  test(`observed case ${c.id}`, () => {
    const result = compute(toEvents(c.events, resolver(c)), c.settings);
    const remaining = result.expected.map((o) => ({
      kind: o.kind as string,
      orZarua: o.orZarua,
      from: o.from.day * 1440 + o.from.minutes,
      to: o.to.day * 1440 + o.to.minutes,
    }));
    const missing: string[] = [];
    for (const e of c.expected) {
      const at = remaining.findIndex(
        (o) =>
          o.kind === e.kind &&
          o.orZarua === e.orZarua &&
          o.from === wall(e.from) &&
          o.to === wall(e.to),
      );
      if (at < 0) missing.push(`${e.kind}${e.orZarua ? ' (or zarua)' : ''} ${e.from} - ${e.to}`);
      else remaining.splice(at, 1);
    }
    const show = (m: number): string => `${isoFromDay(Math.floor(m / 1440))} ${Math.floor((m % 1440) / 60)}:${String(m % 60).padStart(2, '0')}`;
    const extra = remaining.map((o) => `${o.kind}${o.orZarua ? ' (or zarua)' : ''} ${show(o.from)} - ${show(o.to)}`);
    assert.deepEqual({ missing, extra }, { missing: [], extra: [] });

    // The only questions left open are those the recording left without an answer.
    const last = c.events[c.events.length - 1]!;
    const open = last.type === 'patternDecision' && last.answer === 'unanswered' ? [last.question] : [];
    assert.deepEqual(result.questions.map((q) => q.kind), open);
  });
}

for (const c of immersionCases) {
  test(`immersion after hefsek ${c.hefsek}: ${c.reason}`, () => {
    // The full recorded history up to this hefsek, when one of the cases contains it; otherwise the sighting alone.
    const source = cases.find((k) => {
      const at = k.events.findIndex((e) => e.type === 'sighting' && e.date === c.sighting && e.time === c.time);
      return at >= 0 && k.settings.orZarua === 'includingCarriedIntervals';
    });
    let events: EngineEvent[];
    if (source) {
      const at = source.events.findIndex((e) => e.type === 'sighting' && e.date === c.sighting && e.time === c.time);
      const history = source.events.slice(0, at + 1);
      events = toEvents(history, resolver({ ...source, events: history }));
    } else {
      events = [{ type: 'sighting', id: 's', date: c.sighting, time: c.time, location: locations['beitShemesh']! }];
    }
    events.push({ type: 'hefsek', id: 'h', date: c.hefsek });
    const result = compute(events, (source ?? cases[0]!).settings);
    assert.equal(isoFromDay(result.immersion!.eveningDay), c.expectedEvening);
  });
}

test('wall-clock conversion round-trips', () => {
  const day = dayFromIso('2026-07-01');
  assert.equal(new Date(instantFromLocal(day, 600, 'Asia/Jerusalem')).toISOString(), '2026-07-01T07:00:00.000Z');
});
