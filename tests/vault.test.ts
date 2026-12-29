import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minhagById } from '../engine/src/index.ts';
import { DEFAULT_LOCATION, newId, type AppData } from '../src/core/model.ts';
import { NotABackupError, Store } from '../src/core/store.ts';
import { DamagedVaultError, WrongCodeError } from '../src/core/vault.ts';
import { MemoryPlatform } from './memoryPlatform.ts';

const SECRET = 'invented note 4711';

const addNote = (d: AppData): void => void d.notes.push({ id: newId(), date: '2026-05-01', text: SECRET });
const addSighting = (d: AppData): void =>
  void d.cycles.push({ id: newId(), date: '2026-05-01', time: '10:00', location: DEFAULT_LOCATION, decisions: [] });

async function openStore(platform = new MemoryPlatform()): Promise<{ store: Store; platform: MemoryPlatform }> {
  const store = new Store(platform, 'en');
  await store.start();
  return { store, platform };
}

/** Saving happens in the background; a code change waits in the same line, so it marks the end of earlier writes. */
const settled = async (store: Store): Promise<void> => {
  await store.vault.setCode(null);
};

test('the saved file holds no readable data and opens again on the same device', async () => {
  const { store, platform } = await openStore();
  assert.equal(store.phase, 'ready');
  store.record('addNote', addNote, '2026-05-01');
  await settled(store);
  assert.ok(platform.file);
  for (const word of [SECRET, '4711', '2026-05-01', 'Jerusalem', 'ירושלים', 'cycles', 'notes']) {
    assert.ok(!platform.file.includes(word), `"${word}" is readable in the file`);
  }
  const again = await openStore(platform);
  assert.equal(again.store.phase, 'ready');
  assert.equal(again.store.data.notes[0]?.text, SECRET);
  assert.equal(again.store.undoSteps.length, 1);
});

test('the file does not open on another device', async () => {
  const { platform } = await openStore();
  const other = new MemoryPlatform();
  other.file = platform.file;
  const store = new Store(other, 'en');
  const log = console.error;
  console.error = () => undefined;
  await store.start();
  console.error = log;
  assert.equal(store.phase, 'damaged');
  await assert.rejects(store.vault.load(), DamagedVaultError);
});

test('a lock code: wrong and right codes, changing and removing it', async () => {
  const { store, platform } = await openStore();
  store.record('addNote', addNote);
  await store.vault.setCode('1234');
  assert.ok(store.vault.hasCode);
  store.lock();
  assert.equal(store.phase, 'locked');
  assert.equal(store.data.notes.length, 0);
  assert.equal(store.undoSteps.length, 0);

  const { store: next } = await openStore(platform);
  assert.equal(next.phase, 'locked');
  await assert.rejects(next.unlock('4321'), WrongCodeError);
  assert.equal(next.phase, 'locked');
  await next.unlock('1234');
  assert.equal(next.phase, 'ready');
  assert.equal(next.data.notes[0]?.text, SECRET);

  await next.vault.setCode('98765432');
  next.lock();
  await assert.rejects(next.unlock('1234'), WrongCodeError);
  await next.unlock('98765432');
  await next.vault.setCode(null);
  assert.equal((await openStore(platform)).store.phase, 'ready');
});

test('a fingerprint opens only when accepted, and a new code removes it', async () => {
  const { store, platform } = await openStore();
  await assert.rejects(store.vault.setBiometric(true, 'prompt'));
  await store.vault.setCode('1234');
  await store.vault.setBiometric(true, 'prompt');
  assert.ok(store.vault.hasBiometric);
  store.lock();
  platform.fingerprintAccepted = false;
  await assert.rejects(store.unlockWithBiometric('prompt', 'cancel'));
  assert.equal(store.phase, 'locked');
  platform.fingerprintAccepted = true;
  await store.unlockWithBiometric('prompt', 'cancel');
  assert.equal(store.phase, 'ready');
  await store.vault.setCode('5678');
  assert.equal(store.vault.hasBiometric, false);
});

test('the newest of many quick changes is the one that is kept', async () => {
  const { store, platform } = await openStore();
  for (let i = 0; i < 25; i++) store.record('addNote', addNote);
  await settled(store);
  const again = (await openStore(platform)).store;
  assert.equal(again.data.notes.length, 25);
  assert.equal(again.undoSteps.length, 20);
});

test('undo restores the records and leaves the settings alone', async () => {
  const { store } = await openStore();
  store.record('addNote', addNote);
  store.updateSettings({ theme: 'dark' });
  assert.equal(store.undo()?.label, 'addNote');
  assert.equal(store.data.notes.length, 0);
  assert.equal(store.settings.theme, 'dark');
  assert.equal(store.undo(), null);
});

test('a backup opens only with its password and replaces the data', async () => {
  const { store } = await openStore();
  store.record('addSighting', addSighting);
  store.updateSettings({ minhag: 'belz', rules: minhagById('belz').settings });
  const file = await store.exportBackup('long password');
  assert.ok(!file.includes('2026-05-01'));

  const { store: other } = await openStore();
  await assert.rejects(other.readBackup(file, 'wrong password'));
  await assert.rejects(other.readBackup('hello', 'long password'), NotABackupError);
  await assert.rejects(other.readBackup('{"app":"another"}', 'long password'), NotABackupError);
  const data = await other.readBackup(file, 'long password');
  assert.equal(other.data.cycles.length, 0, 'reading alone changes nothing');
  other.applyBackup(data);
  assert.equal(other.data.cycles.length, 1);
  assert.equal(other.settings.minhag, 'belz');
});

test('deleting everything leaves an empty file, no code and no reminders', async () => {
  const { store, platform } = await openStore();
  store.record('addSighting', addSighting);
  await store.vault.setCode('1234');
  const before = platform.file;
  await store.eraseAll();
  assert.notEqual(platform.file, before);
  assert.deepEqual(platform.scheduled.at(-1), []);
  assert.equal(store.vault.hasCode, false);
  assert.equal(store.data.cycles.length, 0);
  assert.equal(store.data.welcomed, false);
  assert.equal((await openStore(platform)).store.data.cycles.length, 0);
});

test('undoing a record keeps the ticks of the preparation list; undoing a reset brings them back', async () => {
  const { store } = await openStore();
  const tick = (id: string): void => store.update((d) => void d.checklistDone.push(id));
  tick('a');
  store.record('addNote', addNote);
  tick('b');
  store.undo();
  assert.equal(store.data.notes.length, 0);
  assert.deepEqual(store.data.checklistDone, ['a', 'b']);
  store.record('resetChecklist', (d) => { d.checklistDone = []; });
  store.undo();
  assert.deepEqual(store.data.checklistDone, ['a', 'b']);
});
