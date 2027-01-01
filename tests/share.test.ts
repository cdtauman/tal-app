/** A file that was handed to another app stays until that app has surely read it. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { phone } from './phone.ts';
import { Store } from '../src/core/store.ts';
import { nativePlatform } from '../src/platform/native.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const shared = (): string[] => [...phone.files].filter(([f]) => f.startsWith('CACHE/')).map(([, text]) => text);
/** The app the file was given to reads it by this address, whenever it gets to it. */
const given: string[] = [];
const readGiven = (i: number): string | undefined => phone.files.get(given[i]!.replace('file:///', ''));

beforeEach(() => {
  phone.reset();
  given.length = 0;
  phone.share = async (files) => void given.push(...files);
});

test('a slow upload still finds the backup long after the share sheet closed', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2027, 0, 1) });
  await nativePlatform.shareFile('tal-backup-2027-01-01.json', 'application/json', 'sealed', true);
  for (const wait of [MINUTE, 10 * MINUTE, 5 * HOUR]) {
    t.mock.timers.tick(wait);
    await nativePlatform.cleanShared?.(false);
    assert.equal(readGiven(0), 'sealed');
  }
  assert.ok(given[0]!.endsWith('/tal-backup-2027-01-01.json'), 'under its own name');
});

test('a second file of the same name does not change the first one while it is being sent', async () => {
  await nativePlatform.shareFile('tal.csv', 'text/csv', 'first');
  await nativePlatform.shareFile('tal.csv', 'text/csv', 'second');
  assert.deepEqual([readGiven(0), readGiven(1)], ['first', 'second']);
});

test('files are removed later: readable ones after an hour, an encrypted backup after a day', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2027, 0, 1) });
  phone.files.set('CACHE/share/tal.csv', 'left by version 0.5.0');
  await nativePlatform.shareFile('tal.csv', 'text/csv', 'readable');
  await nativePlatform.shareFile('b.json', 'application/json', 'sealed', true);
  t.mock.timers.tick(50 * MINUTE);
  await nativePlatform.cleanShared(false);
  assert.deepEqual(shared(), ['readable', 'sealed']);
  t.mock.timers.tick(11 * MINUTE);
  await nativePlatform.cleanShared(false);
  assert.deepEqual(shared(), ['sealed']);
  t.mock.timers.tick(24 * HOUR);
  await nativePlatform.cleanShared(false);
  assert.deepEqual(shared(), []);
  await nativePlatform.cleanShared(false);
});

test('a file that nobody took is removed at once', async () => {
  phone.share = async () => { throw new Error('Share canceled'); };
  await assert.rejects(nativePlatform.shareFile('tal.csv', 'text/csv', 'readable'), /canceled/);
  assert.deepEqual(shared(), []);
});

test('deleting everything removes the files that were shared as well', async () => {
  const store = new Store(nativePlatform, 'en');
  await store.start();
  await nativePlatform.shareFile('tal.csv', 'text/csv', 'readable');
  await store.eraseAll();
  assert.deepEqual(shared(), []);
  await store.eraseAll();
});
