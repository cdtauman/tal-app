/** The saved file on the phone: what is done when it cannot be read, and when the app stops in the middle of saving. */
import assert from 'node:assert/strict';
import { beforeEach, test, type TestContext } from 'node:test';
import { Crash, phone } from './phone.ts';
import { newId, type AppData } from '../src/core/model.ts';
import { Store } from '../src/core/store.ts';
import { nativePlatform } from '../src/platform/native.ts';

const VAULT = 'DATA/vault.json';
const NEXT = 'DATA/vault.next.json';

const note = (text: string) => (d: AppData): void => void d.notes.push({ id: newId(), date: '2026-05-01', text });
const notes = (store: Store): string[] => store.data.notes.map((n) => n.text);

async function openStore(): Promise<Store> {
  const store = new Store(nativePlatform, 'en');
  await store.start();
  return store;
}

/** The app closed, and the phone works again. */
async function reopen(): Promise<Store> {
  phone.before = () => undefined;
  return openStore();
}

/** Waits for the saving in the background, which may fail. */
const settled = (store: Store): Promise<void> => store.vault.setCode(null).catch(() => undefined);

async function withNotes(...texts: string[]): Promise<Store> {
  const store = await openStore();
  for (const text of texts) store.record('addNote', note(text));
  await settled(store);
  assert.equal(store.saveFailed, false);
  return store;
}

const quiet = (t: TestContext): void => void t.mock.method(console, 'error', () => undefined);
const fail = (when: (step: string, file: string) => boolean, error = new Error('I/O error')) => {
  phone.before = (step, file) => {
    if (when(step, file)) throw error;
  };
};

beforeEach(() => phone.reset());

test('no file: a new one is created', async () => {
  const store = await openStore();
  assert.equal(store.phase, 'ready');
  assert.deepEqual([...phone.files.keys()], [VAULT]);
});

test('a file that could not be read is not replaced, and opens on the next try', async (t) => {
  quiet(t);
  await withNotes('one');
  const saved = new Map(phone.files);
  fail((step) => step === 'read');
  const store = await openStore();
  assert.deepEqual(phone.files, saved, 'nothing was written or deleted');
  assert.equal(store.phase, 'unreadable');
  // A change that reaches the store now must not be saved over the file either.
  phone.before = () => undefined;
  store.update((d) => { d.welcomed = true; });
  store.record('addNote', note('two'));
  await settled(store);
  assert.deepEqual(phone.files, saved);
  await store.start();
  assert.equal(store.phase, 'ready');
  assert.deepEqual(notes(store), ['one']);
});

test('the main file is missing and the other one could not be read: nothing is created', async (t) => {
  quiet(t);
  await withNotes('one');
  phone.files.set(NEXT, phone.files.get(VAULT)!);
  phone.files.delete(VAULT);
  const saved = new Map(phone.files);
  fail((step, file) => step === 'read' && file === NEXT);
  assert.equal((await openStore()).phase, 'unreadable');
  assert.deepEqual(phone.files, saved);
  assert.deepEqual(notes(await reopen()), ['one']);
});

test('the main file could not be read: an older copy beside it does not take its place', async (t) => {
  quiet(t);
  await withNotes('old');
  const old = phone.files.get(VAULT)!;
  await withNotes('new');
  phone.files.set(NEXT, old);
  const saved = new Map(phone.files);
  fail((step, file) => step === 'read' && file === VAULT);
  assert.equal((await openStore()).phase, 'unreadable');
  assert.deepEqual(phone.files, saved);
  assert.deepEqual(notes(await reopen()), ['old', 'new']);
});

test('a half-written copy is never taken for a missing file', async (t) => {
  quiet(t);
  await withNotes('one');
  const half = phone.files.get(VAULT)!.slice(0, 100);
  phone.files.set(NEXT, half);
  assert.deepEqual(notes(await reopen()), ['one'], 'beside a whole file it changes nothing');
  phone.files.delete(VAULT);
  phone.files.set(NEXT, half);
  assert.equal((await openStore()).phase, 'damaged');
  assert.equal(phone.files.get(NEXT), half, 'alone it stays as it is');
});

test('a half-written main file beside a whole copy: the copy opens', async () => {
  await withNotes('one');
  const whole = phone.files.get(VAULT)!;
  phone.files.set(NEXT, whole);
  phone.files.set(VAULT, whole.slice(0, 100));
  assert.deepEqual(notes(await openStore()), ['one']);
});

/** Every step the phone takes while `run` runs, and then the same again, stopping at each of them. */
async function stopAtEveryStep(prepare: () => Promise<Store>, run: (store: Store) => Promise<void>, check: (stop: string) => Promise<void>): Promise<void> {
  let steps = 0;
  phone.reset();
  const first = await prepare();
  phone.before = () => void steps++;
  await run(first);
  assert.ok(steps > 0);
  for (let stop = 1; stop <= steps; stop++) {
    phone.reset();
    const store = await prepare();
    let n = 0;
    let where = '';
    // After the crash nothing more happens on the phone.
    phone.before = (step, file) => {
      n++;
      if (n === stop) where = `${step} ${file}`;
      if (n >= stop) throw new Crash();
    };
    await run(store);
    phone.before = () => undefined;
    await check(`stopped at step ${stop}: ${where}`);
  }
}

test('a crash at any step of saving leaves the old or the new version', async (t) => {
  quiet(t);
  const save = async (store: Store): Promise<void> => {
    store.record('addNote', note('two'));
    await settled(store);
  };
  await stopAtEveryStep(() => withNotes('one'), save, async (stop) => {
    const store = await openStore();
    assert.equal(store.phase, 'ready', stop);
    assert.ok(['one', 'one,two'].includes(notes(store).join()), stop);
  });
});

test('the only copy is never written over: a crash in the first save after a crash', async (t) => {
  quiet(t);
  const save = async (store: Store): Promise<void> => {
    store.record('addNote', note('two'));
    await settled(store);
  };
  // What version 0.5.0 leaves when it stops between deleting the old file and renaming the new one.
  const onlyNext = async (): Promise<Store> => {
    await withNotes('one');
    phone.files.set(NEXT, phone.files.get(VAULT)!);
    phone.files.delete(VAULT);
    return openStore();
  };
  await stopAtEveryStep(onlyNext, save, async (stop) => {
    const store = await openStore();
    assert.equal(store.phase, 'ready', stop);
    assert.ok(notes(store).includes('one'), stop);
  });
});

test('deleting everything, stopped at any step, never brings back an older version', async (t) => {
  quiet(t);
  const prepare = async (): Promise<Store> => {
    const store = await withNotes('old');
    const old = phone.files.get(VAULT)!;
    store.record('addNote', note('new'));
    await settled(store);
    phone.files.set(NEXT, old);
    return store;
  };
  await stopAtEveryStep(prepare, (store) => store.eraseAll().catch(() => undefined), async (stop) => {
    const store = await openStore();
    assert.notEqual(notes(store).join(), 'old', stop);
  });
});

test('deleting everything says so when the file was not deleted, and the records are still there', async (t) => {
  quiet(t);
  const store = await withNotes('one');
  fail((step) => step === 'delete');
  await assert.rejects(store.eraseAll());
  assert.deepEqual(notes(await reopen()), ['one']);
});

test('the key store did not answer: this is not a damaged file', async (t) => {
  quiet(t);
  await withNotes('one');
  const saved = new Map(phone.files);
  phone.keyError = 'KEY';
  const store = await openStore();
  assert.equal(store.phase, 'unreadable');
  phone.keyError = null;
  await store.start();
  assert.deepEqual(notes(store), ['one']);
  phone.keyError = 'KEY_GONE';
  assert.equal((await openStore()).phase, 'damaged');
  assert.deepEqual(phone.files, saved);
});
