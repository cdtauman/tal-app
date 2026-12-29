import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasSunTimesAllYear, isKnownTimeZone } from '../engine/src/index.ts';
import { DEFAULT_LOCATION } from '../src/core/model.ts';
import {
  countryName, kilometres, loadCities, MAIN_CITIES, nearestCity, normalise, renamed, samePlace, searchCities, toLocation,
} from '../src/data/cities.ts';

const cities = await loadCities();
const first = (query: string): string | undefined => searchCities(cities, query)[0]?.latin;

test('the list is complete and every entry is usable', () => {
  assert.ok(cities.length > 7000);
  for (const c of cities) {
    assert.ok(c.latin.length > 0 && c.keys.every((k) => k.length > 0 || c.he === null), JSON.stringify(c));
    assert.ok(Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180, c.latin);
    assert.match(c.country, /^[A-Z]{2}$/);
  }
  for (const tz of new Set(cities.map((c) => c.tz))) assert.ok(isKnownTimeZone(tz), tz);
});

test('places entered by hand: unique, three decimals, sun all year, a matching country', () => {
  assert.ok(MAIN_CITIES.length >= 90);
  assert.equal(new Set(MAIN_CITIES.map((c) => c.he)).size, MAIN_CITIES.length);
  for (const c of MAIN_CITIES) {
    assert.match(c.he!, /^[א-ת״׳ ]+$/, c.latin);
    assert.equal(c.lat, Number(c.lat.toFixed(3)));
    assert.equal(c.lon, Number(c.lon.toFixed(3)));
    assert.ok(hasSunTimesAllYear(toLocation(c, 'he')), c.latin);
    const near = nearestCity(cities.filter((x) => x.he === null), c.lat, c.lon)!;
    assert.ok(near.km < 120, `${c.latin} is ${Math.round(near.km)} km from any other city`);
  }
  for (const c of MAIN_CITIES.filter((x) => x.country === 'IL')) {
    assert.ok(c.lat > 29.4 && c.lat < 33.4 && c.lon > 34.2 && c.lon < 35.9 && c.tz === 'Asia/Jerusalem', c.latin);
  }
});

test('the default place and Beit Shemesh match the values used elsewhere', () => {
  assert.ok(MAIN_CITIES.some((c) => samePlace(toLocation(c, 'he'), DEFAULT_LOCATION) && c.he === DEFAULT_LOCATION.name));
  const bs = searchCities(cities, 'בית שמש')[0]!;
  assert.deepEqual([bs.lat, bs.lon], [31.75, 34.987]);
});

test('search in Hebrew and Latin letters, with spelling habits', () => {
  assert.equal(first('ירושלים'), 'Jerusalem');
  assert.equal(first('קרית גת'), 'Kiryat Gat');
  assert.equal(first('כפר חבד'), 'Kfar Chabad');
  assert.equal(first('וויליאמסבורג'), 'Brooklyn');
  assert.equal(first('BORO PARK'), 'Brooklyn');
  assert.equal(first('sao paulo'), 'São Paulo');
  assert.equal(first('safed'), 'Tzfat');
  assert.equal(first('london'), 'London');
  assert.ok(searchCities(cities, 'springfield').length >= 4);
  assert.deepEqual(searchCities(cities, '  '), []);
  assert.deepEqual(searchCities(cities, 'qqqqq'), []);
  assert.equal(normalise('  Saint-Étienne '), 'saint etienne');
  assert.equal(normalise('Tromsø'), 'tromso');
});

test('a position gets the name and time zone of the nearest city', () => {
  assert.equal(nearestCity(cities, 31.7, 35.12)!.city.latin, 'Beitar Illit');
  assert.equal(nearestCity(cities, 31.83, 35.24)!.city.tz, 'Asia/Jerusalem');
  assert.equal(nearestCity(cities, 40.1, -74.2)!.city.latin, 'Lakewood, New Jersey');
  assert.equal(nearestCity(cities, 45.76, 4.85)!.city.tz, 'Europe/Paris');
  assert.ok(Math.abs(kilometres(31.778, 35.235, 32.085, 34.782) - 55) < 2);
});

test('places without sunrise or sunset all year can be recognised', () => {
  const north = searchCities(cities, 'murmansk')[0]!;
  assert.equal(hasSunTimesAllYear(toLocation(north, 'en')), false);
});

test('names follow the language, except a name the user gave', () => {
  assert.equal(renamed(DEFAULT_LOCATION, 'en').name, 'Jerusalem');
  assert.equal(renamed({ ...DEFAULT_LOCATION, name: 'Home' }, 'he').name, 'Home');
  assert.equal(countryName('IL', 'he'), 'ישראל');
  assert.equal(countryName('GB', 'ru'), 'Великобритания');
});
