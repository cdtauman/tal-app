/**
 * Writes src/data/cityData.ts from the `city-timezones` package (MIT).
 * Run from the app folder after changing places.ts or updating the package: node scripts/build-cities.mjs
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { PLACES } from '../src/data/places.ts';

const { cityMapping } = createRequire(import.meta.url)('city-timezones');

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const kilometres = (aLat, aLon, bLat, bLon) =>
  Math.hypot(aLat - bLat, (aLon - bLon) * Math.cos((aLat * Math.PI) / 180)) * 111.2;
const knownZone = (tz) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return Boolean(tz);
  } catch {
    return false;
  }
};
// The package has no usable code for these two.
const country = (c) => (/^[A-Z]{2}$/.test(c.iso2) ? c.iso2 : { Kosovo: 'XK', Somaliland: 'SO' }[c.country]);

/** Already in the hand-made list: the same name nearby, or practically the same spot. */
const listed = (c) =>
  PLACES.some(([, latin, , lat, lon, , also]) => {
    const away = kilometres(lat, lon, c.lat, c.lng);
    const names = [latin.split(',')[0], ...(also ?? '').split(',')].map(plain);
    return away < 3 || (away < 40 && names.includes(plain(c.city)));
  });

const cities = cityMapping
  .filter((c) => c.city && country(c) && knownZone(c.timezone) && !listed(c))
  .sort((a, b) => b.pop - a.pop);

const names = new Map();
for (const c of cities) names.set(`${c.city}|${country(c)}`, (names.get(`${c.city}|${country(c)}`) ?? 0) + 1);

const zones = [...new Set(cities.map((c) => c.timezone))].sort();
const clean = (s) => s.replace(/[|\n`\\$]/g, ' ').trim();
const line = (c) => {
  const shared = names.get(`${c.city}|${country(c)}`) > 1 && c.province;
  const name = clean(shared ? `${c.city}, ${c.province}` : c.city);
  return [name, country(c), c.lat.toFixed(3), c.lng.toFixed(3), zones.indexOf(c.timezone)].join('|');
};
const lines = [...new Set(cities.map(line))];

writeFileSync(
  new URL('../src/data/cityData.ts', import.meta.url),
  `/** Made by scripts/build-cities.mjs from the city-timezones package (MIT). Do not edit by hand. */
export const ZONES = ${JSON.stringify(zones.join(' '))}.split(' ');

/** name|country|latitude|longitude|index in ZONES, most populous first. */
export const CITIES = \`${lines.join('\n')}\`;
`,
);
console.log(`${lines.length} cities, ${zones.length} time zones`);

// Hand-entered coordinates that disagree with the package are worth a second look.
for (const [, latin, iso, lat, lon] of PLACES) {
  const same = cityMapping.find((c) => country(c) === iso && plain(c.city) === plain(latin));
  if (same && kilometres(lat, lon, same.lat, same.lng) > 12) {
    console.log(`check ${latin}: ${lat}, ${lon} / package ${same.lat.toFixed(3)}, ${same.lng.toFixed(3)}`);
  }
}
