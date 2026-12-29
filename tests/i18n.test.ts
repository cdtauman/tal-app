import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';

const LANGS = ['he', 'en', 'fr', 'es', 'ru'] as const;
type Area = Record<(typeof LANGS)[number], Record<string, string>>;

/** Latin words that may appear in Hebrew and Russian texts: a file type, a key on the keyboard and a program. */
const ALLOWED_LATIN: readonly string[] = ['PDF', 'Enter', 'Excel'];
/** Plural forms each language needs, separated by "|". */
const FORMS = { he: 3, en: 2, fr: 2, es: 2, ru: 3 } as const;

const folder = new URL('../src/i18n/strings/', import.meta.url);
const areas: [string, Area][] = [];
for (const file of readdirSync(folder).filter((f) => f.endsWith('.ts'))) {
  const module = (await import(new URL(file, folder).href)) as Record<string, unknown>;
  for (const [name, value] of Object.entries(module)) {
    if (value !== null && typeof value === 'object' && 'he' in value) areas.push([`${file} ${name}`, value as Area]);
  }
}

const places = (text: string): string => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(' ');

/** Runs a check on every text and lists all failures together. */
function check(problem: (text: string, lang: (typeof LANGS)[number], area: Area, key: string) => string | false | null): void {
  const found: string[] = [];
  for (const [name, area] of areas) {
    for (const lang of LANGS) {
      for (const [key, text] of Object.entries(area[lang])) {
        const p = problem(text, lang, area, key);
        if (p) found.push(`${name} ${lang}.${key}: ${p}`);
      }
    }
  }
  assert.deepEqual(found, []);
}

test('texts were found', () => {
  assert.ok(areas.length >= 8);
});

test('every area has the same keys in all languages', () => {
  for (const [name, area] of areas) {
    assert.deepEqual(Object.keys(area).sort(), [...LANGS].sort(), name);
    for (const lang of LANGS) assert.deepEqual(Object.keys(area[lang]).sort(), Object.keys(area.he).sort(), `${name} ${lang}`);
  }
});

test('no text is empty', () => check((text) => (typeof text !== 'string' || text.trim() === '') && 'empty'));

test('the same places to fill in every language', () =>
  check((text, _lang, area, key) => places(text) !== places(area.he[key]!) && `${places(text)} instead of ${places(area.he[key]!)}`));

test('every plural has the forms its language needs', () =>
  check((text, lang) => text.includes('|') && text.split('|').length !== FORMS[lang] && `${text.split('|').length} forms`));

test('no Latin words in Hebrew', () =>
  check((text, lang) => {
    if (lang !== 'he') return false;
    const words = (text.replace(/\{\w+\}/g, '').match(/\p{Script=Latin}+/gu) ?? []).filter((w) => !ALLOWED_LATIN.includes(w));
    return words.length > 0 && words.join(' ');
  }));

test('no Hebrew letters in the other languages', () => check((text, lang) => lang !== 'he' && /\p{Script=Hebrew}/u.test(text) && text));

test('Russian is written in Russian letters', () =>
  check((text, lang) => {
    const words = lang === 'ru' ? (text.replace(/\{\w+\}/g, '').match(/\p{Script=Latin}{2,}/gu) ?? []) : [];
    const left = words.filter((w) => !ALLOWED_LATIN.includes(w));
    return left.length > 0 && left.join(' ');
  }));
