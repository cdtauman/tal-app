/** The checks run from files inside the repository, so that they run everywhere and not only on the computer where it was written. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (file: URL): string => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const root = new URL('../../', import.meta.url);

test('no check reads a file from outside the repository', () => {
  for (const folder of ['engine/test/', 'tests/']) {
    for (const name of readdirSync(new URL(folder, root)).filter((n) => n.endsWith('.ts'))) {
      const file = new URL(folder + name, root);
      for (const [, path] of readFileSync(file, 'utf8').matchAll(/new URL\('([^']+)', import\.meta\.url\)/g)) {
        assert.ok(fileURLToPath(new URL(path!, file)).startsWith(fileURLToPath(root)), `${name}: ${path}`);
      }
    }
  }
});

test('where the working folder of the owner is around the repository, its copy of the rules is the same', (t) => {
  for (const name of ['2-כללי-חישוב.md', '2-מקרי-בדיקה.json']) {
    const outside = new URL(`../${name}`, root);
    if (!existsSync(outside)) return t.skip('only the repository is here');
    assert.ok(read(outside) === read(new URL(`engine/rules/${name}`, root)), name);
  }
});
