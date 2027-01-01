/** Undo takes back its own step only, and nothing that was saved beside the list of steps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_LOCATION, type AppData, type StoredCycle } from '../src/core/model.ts';
import { Store, type UndoLabel } from '../src/core/store.ts';
import { MemoryPlatform } from './memoryPlatform.ts';

const cycle = (id: string): StoredCycle => ({ id, date: id, time: '10:00', location: DEFAULT_LOCATION, decisions: [] });
const contact = (id: string) => ({ id, name: id, email: `${id}@example.com`, role: 'rabbi' as const });
const entry = (id: string, name = id) => ({ id, category: 'c', name, description: '', contact: '', phones: [], website: '' });
const observation = (id: string, text = id) => ({ id, date: '2026-05-01', type: 'stain' as const, text, answered: false });

/** A little of everything. */
function fill(d: AppData): void {
  d.cycles = ['2026-03-01', '2026-04-01', '2026-05-01'].map(cycle);
  d.notes = ['n1', 'n2', 'n3'].map((id) => ({ id, date: '2026-05-01', text: id }));
  d.customOnot = ['o1', 'o2'].map((id) => ({ id, date: '2026-05-10', part: 'day' as const, name: id }));
  d.checks = ['k1', 'k2'].map((id) => ({ id, date: '2026-05-08', time: 'morning' as const }));
  d.observations = ['b1', 'b2'].map((id) => observation(id));
  d.checklistDone = ['a', 'b'];
  d.contacts = ['c1', 'c2', 'c3'].map(contact);
  d.resources = ['r1', 'r2', 'r3'].map((id) => entry(id));
}

/** Every step the app has, as the screens make it. */
const STEPS: Record<UndoLabel, (d: AppData) => void> = {
  addSighting: (d) => void d.cycles.push(cycle('2026-06-01')),
  editSighting: (d) => { d.cycles = d.cycles.map((c) => (c.id === '2026-04-01' ? { ...c, date: '2026-05-20', birth: true } : c)); },
  deleteSighting: (d) => { d.cycles = d.cycles.filter((c) => c.id !== '2026-04-01'); },
  addHefsek: (d) => { d.cycles[2]!.hefsek = { id: 'h', date: '2026-05-06' }; },
  editHefsek: (d) => { d.cycles[1]!.hefsek = { id: 'h', date: '2026-04-07' }; },
  deleteHefsek: (d) => { delete d.cycles[0]!.hefsek; },
  answerPattern: (d) => void d.cycles[2]!.decisions.push({ id: 'd', question: 'establish', pattern: 'p', answer: 'reject' }),
  addNote: (d) => void d.notes.push({ id: 'n4', date: '2026-05-02', text: 'new' }),
  editNote: (d) => { d.notes[1]!.text = 'changed'; },
  deleteNote: (d) => { d.notes = d.notes.filter((n) => n.id !== 'n1'); },
  addCustomOnah: (d) => void d.customOnot.push({ id: 'o3', date: '2026-05-11', part: 'night', name: '' }),
  deleteCustomOnah: (d) => { d.customOnot = d.customOnot.filter((o) => o.id !== 'o1'); },
  markCheck: (d) => { d.checks = d.checks.filter((k) => k.id !== 'k1'); },
  addObservation: (d) => void d.observations.push(observation('b3')),
  editObservation: (d) => { d.observations[0] = { ...d.observations[0]!, answered: true, answer: 'yes' }; },
  deleteObservation: (d) => { d.observations = d.observations.filter((o) => o.id !== 'b2'); },
  resetChecklist: (d) => { d.checklistDone = []; },
  importHistory: (d) => { d.cycles = ['2026-01-01', '2026-02-01'].map(cycle); },
  addResource: (d) => void d.resources.push(entry('r4')),
  editResource: (d) => { d.resources[2] = entry('r3', 'changed'); },
  deleteResource: (d) => { d.resources = d.resources.filter((r) => r.id !== 'r2'); },
  deleteContact: (d) => { d.contacts = d.contacts.filter((c) => c.id !== 'c1'); },
};
const LABELS = Object.keys(STEPS) as UndoLabel[];

/** What the screens save without a step: a contact added while writing a message, a tick, a setting. */
function besideTheSteps(d: AppData): void {
  d.contacts.push(contact('later'));
  d.checklistDone.push('later');
  d.settings.theme = 'dark';
}

async function filled(platform = new MemoryPlatform()): Promise<Store> {
  const store = new Store(platform, 'en');
  await store.start();
  store.update(fill);
  return store;
}

for (const label of LABELS) {
  test(`undoing ${label} keeps what was saved after it without a step`, async () => {
    const store = await filled();
    const expected = structuredClone(store.data) as AppData;
    store.record(label, STEPS[label]);
    store.update(besideTheSteps);
    store.undo();
    besideTheSteps(expected);
    // Where a later item stands in the list does not matter, as long as the earlier ones keep their order.
    assert.deepEqual(store.data, expected);
  });
}

test('undoing all the steps one after another gives back the beginning, in the same order', async () => {
  const store = await filled();
  const expected = structuredClone(store.data);
  // Two steps on the same item, and steps that depend on each other.
  const order: UndoLabel[] = ['editNote', 'deleteNote', 'addNote', 'editSighting', 'addHefsek', 'deleteSighting', 'importHistory', 'addSighting',
    'deleteResource', 'deleteContact', 'markCheck', 'deleteObservation', 'resetChecklist', 'deleteCustomOnah'];
  for (const label of order) store.record(label, STEPS[label]);
  for (const label of [...order].reverse()) assert.equal(store.undo()?.label, label);
  assert.deepEqual(store.data, expected);
});

test('undo still works after the app was closed', async () => {
  const platform = new MemoryPlatform();
  const store = await filled(platform);
  store.record('deleteSighting', STEPS.deleteSighting);
  store.update(besideTheSteps);
  await store.vault.setCode(null);
  const again = new Store(platform, 'en');
  await again.start();
  again.undo();
  assert.deepEqual(again.data.cycles.map((c) => c.id), ['2026-03-01', '2026-04-01', '2026-05-01']);
  assert.ok(again.data.contacts.some((c) => c.id === 'later'));
});

test('steps saved by version 0.5.0, which kept a copy of everything, are undone without losing later contacts', async () => {
  const platform = new MemoryPlatform();
  const store = await filled(platform);
  const expected = structuredClone(store.data) as AppData;
  // The file as the earlier version wrote it: every step with all the records as they were before it.
  const copy = (d: Readonly<AppData>) => {
    const { version: _v, settings: _s, welcomed: _w, ...rest } = structuredClone(d);
    return rest;
  };
  const undo: unknown[] = [];
  let data = structuredClone(store.data) as AppData;
  for (const label of ['deleteContact', 'editNote', 'deleteSighting', 'resetChecklist', 'importHistory'] as const) {
    undo.push({ label, at: 1, before: copy(data) });
    data = structuredClone(data);
    STEPS[label](data);
    data.contacts.push(contact(`after ${label}`));
    data.checklistDone.push(`after ${label}`);
  }
  await store.vault.save(JSON.stringify({ data, undo }));

  const again = new Store(platform, 'en');
  await again.start();
  assert.equal(again.phase, 'ready');
  assert.equal(again.undoSteps.length, 5);
  while (again.undo());
  for (const key of ['cycles', 'notes', 'customOnot', 'checks', 'observations', 'resources'] as const) {
    assert.deepEqual(again.data[key], expected[key], key);
  }
  const later = ['deleteContact', 'editNote', 'deleteSighting', 'resetChecklist', 'importHistory'].map((l) => `after ${l}`);
  assert.deepEqual(again.data.contacts.map((c) => c.id), ['c1', 'c2', 'c3', ...later]);
  // Ticks made before the reset were cleared by it and come back; those made after it stay.
  assert.deepEqual([...again.data.checklistDone].sort(), ['a', 'b', ...later].sort());
});
