import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ResourceEntry } from '../src/core/model.ts';
import { LANGUAGES } from '../src/i18n/index.ts';
import { resourcesStrings } from '../src/i18n/strings/resources.ts';
import { CHECKLIST, countDone } from '../src/logic/checklist.ts';
import { CATEGORIES, categoryOf, matches, phoneLink, websiteLink } from '../src/screens/resources/directory.ts';

const items = CHECKLIST.flatMap((g) => g.items);

test('ids in the preparation list are unique', () => {
  for (const ids of [items.map((i) => i.id), CHECKLIST.map((g) => g.id)]) assert.equal(new Set(ids).size, ids.length);
});

test('every group and item has its own text in every language, in the right letters', () => {
  for (const { code } of LANGUAGES) {
    const all = [...CHECKLIST.map((g) => g.title[code]), ...items.map((i) => i.text[code])];
    assert.equal(new Set(all).size, all.length, code);
    for (const text of all) {
      assert.ok(text.trim(), code);
      assert.doesNotMatch(text, /[—·]/, text);
      const other = code === 'he' ? /[\p{Script=Latin}\p{Script=Cyrillic}]/u
        : code === 'ru' ? /[\p{Script=Latin}\p{Script=Hebrew}]/u : /[\p{Script=Hebrew}\p{Script=Cyrillic}]/u;
      assert.doesNotMatch(text, other, text);
    }
  }
});

test('only items that are still in the list are counted', () => {
  assert.equal(countDone(items, []), 0);
  assert.equal(countDone(items, [items[0]!.id, items[1]!.id, 'removed-long-ago']), 2);
  assert.equal(countDone(CHECKLIST[1]!.items, [items[0]!.id]), 0);
});

test('every category has a name', () => {
  for (const c of CATEGORIES) assert.ok(resourcesStrings.he[c]);
});

test('websites: only http and https', () => {
  assert.equal(websiteLink('https://example.org/a?b=1'), 'https://example.org/a?b=1');
  assert.equal(websiteLink('HTTP://example.org'), 'http://example.org/');
  assert.equal(websiteLink(' example.org/page '), 'https://example.org/page');
  assert.equal(websiteLink('example.org:8080'), 'https://example.org:8080/');
  for (const bad of [
    '', 'example', 'javascript:alert(1)', 'JavaScript:alert(1)', 'java\nscript:alert(1)', 'javascript:1', 'data:text/html,x',
    'file:///etc/hosts', 'intent://example.org#Intent;end', 'mailto:a@example.org', 'tel:0500000000', 'http:example', 'two words.org',
    'https://name:secret@example.org',
  ]) assert.equal(websiteLink(bad), null, bad);
});

test('phone numbers', () => {
  assert.equal(phoneLink('050-000 0000'), 'tel:0500000000');
  assert.equal(phoneLink('+1 (555) 010.0000'), 'tel:+15550100000');
  assert.equal(phoneLink('*1234'), 'tel:*1234');
  assert.equal(phoneLink('#12*3'), 'tel:%2312*3');
  for (const bad of ['', '12', 'call me', '050;ext=1', '050,1']) assert.equal(phoneLink(bad), null, bad);
});

test('search', () => {
  const entry: ResourceEntry = {
    id: 'a', category: 'birth', name: 'Élan de vie', description: 'ליווי אחרי לידה', contact: 'Test', phones: ['050-000 1234'], website: 'https://example.org',
  };
  const found = (search: string): boolean => matches(entry, 'לידה ואחריה', search);
  for (const yes of ['', 'elan', 'VIE', 'vie elan', 'ואחריה', 'לִידָה', '0500001234', '050 0001', '000-12', 'example']) assert.ok(found(yes), yes);
  for (const no of ['elan nothing', '0599', 'אחר לגמרי']) assert.ok(!found(no), no);
});

test('an unknown category goes to the last one', () => {
  assert.equal(categoryOf({ category: 'fertility' } as ResourceEntry), 'fertility');
  assert.equal(categoryOf({ category: 'later' } as ResourceEntry), 'other');
});
