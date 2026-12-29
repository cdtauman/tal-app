import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addMonths, clockChangeOn, dayFromCivil, dayFromHebrew, dayFromIso, daysInMonth, formatMoment, hasSunTimesAllYear,
  hebrewFromDay, holidaysOn, isLeapYear, isoFromDay, localMoment, monthsBetween, monthsInYear, onahOfTime, onahIndex,
  sunrise, sunset, tishaBeavObserved, weekdayOfDay, zoneOffset, type GeoLocation, type HolidayPlace,
} from '../src/index.ts';

const beitShemesh: GeoLocation = { name: 'Beit Shemesh', lat: 31.75, lon: 34.987, tz: 'Asia/Jerusalem' };
const newYork: GeoLocation = { name: 'New York', lat: 40.7128, lon: -74.006, tz: 'America/New_York' };
const tromso: GeoLocation = { name: 'Tromso', lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' };

test('civil dates round-trip and reject impossible dates', () => {
  for (let d = -30_000; d < 60_000; d += 17) assert.equal(dayFromIso(isoFromDay(d)), d);
  assert.throws(() => dayFromIso('2026-02-30'), RangeError);
  assert.throws(() => dayFromIso('2026-2-3'), RangeError);
  assert.equal(weekdayOfDay(dayFromIso('2026-12-29')), 2);
});

test('the Hebrew calendar agrees with the platform calendar for every day of 1950-2099', () => {
  const names = ['Nisan', 'Iyar', 'Sivan', 'Tamuz', 'Av', 'Elul', 'Tishri', 'Heshvan', 'Kislev', 'Tevet', 'Shevat'];
  const f = new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
  const from = dayFromCivil(1950, 1, 1);
  const to = dayFromCivil(2099, 12, 31);
  for (let d = from; d <= to; d++) {
    const parts = Object.fromEntries(f.formatToParts(d * 86_400_000).map((p) => [p.type, p.value]));
    const h = hebrewFromDay(d);
    const expectedName = h.month <= 11 ? names[h.month - 1] : h.month === 13 ? 'Adar II' : isLeapYear(h.year) ? 'Adar I' : 'Adar';
    assert.equal(`${h.day} ${expectedName} ${h.year}`, `${parts['day']} ${parts['month']} ${parts['year']}`, isoFromDay(d));
    assert.equal(dayFromHebrew(h.year, h.month, h.day), d);
  }
});

test('Hebrew months follow one another, with Adar I, Adar II and Nisan as ordinary neighbours', () => {
  assert.deepEqual(addMonths(5787, 12, 1), { year: 5787, month: 13 });
  assert.deepEqual(addMonths(5787, 13, 1), { year: 5787, month: 1 });
  assert.deepEqual(addMonths(5787, 6, 1), { year: 5788, month: 7 });
  assert.equal(monthsInYear(5787), 13);
  assert.equal(monthsBetween({ year: 5787, month: 7, day: 1 }, { year: 5788, month: 7, day: 1 }), 13);
  assert.equal(monthsBetween({ year: 5788, month: 7, day: 1 }, { year: 5787, month: 7, day: 1 }), -1);
  assert.ok([29, 30].includes(daysInMonth(5788, 8)));
  // One step at a time and a long jump arrive at the same month, and back.
  let at = { year: 5700, month: 7 };
  for (let n = 1; n < 3000; n++) {
    at = addMonths(at.year, at.month, 1);
    assert.deepEqual(addMonths(5700, 7, n), at);
    assert.deepEqual(addMonths(at.year, at.month, -n), { year: 5700, month: 7 });
    assert.equal(monthsBetween({ year: 5700, month: 7, day: 1 }, { ...at, day: 1 }), n);
  }
});

test('sun times match the observed app to the minute, across a clock change and in another country', () => {
  assert.equal(formatMoment(sunset(dayFromIso('2026-09-02'), beitShemesh)), '2026-09-02 19:03');
  assert.equal(formatMoment(sunrise(dayFromIso('2026-09-03'), beitShemesh)), '2026-09-03 06:17');
  assert.equal(formatMoment(sunset(dayFromIso('2026-09-04'), beitShemesh)), '2026-09-04 19:01');
  assert.equal(formatMoment(sunset(dayFromIso('2028-01-19'), newYork)), '2028-01-19 16:57');
  assert.equal(clockChangeOn(dayFromIso('2026-10-25'), 'Asia/Jerusalem'), -60);
  assert.equal(clockChangeOn(dayFromIso('2026-10-24'), 'Asia/Jerusalem'), 0);
  assert.equal(zoneOffset('America/New_York', Date.UTC(2026, 6, 1)), -240);
  assert.equal(localMoment(Date.UTC(2026, 11, 29, 1), 'America/New_York').day, dayFromIso('2026-12-28'));
});

test('a place without sunrise on some days is reported', () => {
  assert.equal(hasSunTimesAllYear(beitShemesh), true);
  assert.equal(hasSunTimesAllYear(tromso), false);
  assert.throws(() => sunset(dayFromIso('2026-06-21'), tromso), /does not rise or set/);
});

test('beside the date line the sun still rises and sets on the local date', () => {
  const places: GeoLocation[] = [
    { name: 'Apia', lat: -13.83, lon: -171.77, tz: 'Pacific/Apia' },
    { name: 'Tongatapu', lat: -21.14, lon: -175.2, tz: 'Pacific/Tongatapu' },
    { name: 'Kiritimati', lat: 1.87, lon: -157.4, tz: 'Pacific/Kiritimati' },
    { name: 'Chatham', lat: -43.95, lon: -176.55, tz: 'Pacific/Chatham' },
    { name: 'Adak', lat: 51.88, lon: -176.65, tz: 'America/Adak' },
    { name: 'Suva', lat: -18.14, lon: 178.44, tz: 'Pacific/Fiji' },
  ];
  for (const place of places) {
    for (let day = dayFromIso('2026-01-01'); day < dayFromIso('2027-01-01'); day += 7) {
      assert.deepEqual([sunrise(day, place).day, sunset(day, place).day], [day, day], `${place.name} ${isoFromDay(day)}`);
      assert.equal(onahOfTime(day, '10:00', place), onahIndex(day, 'day'), place.name);
    }
  }
});

test('where the sun sets after midnight, the daytime lasts until then', () => {
  const reykjavik: GeoLocation = { name: 'Reykjavik', lat: 64.147, lon: -21.94, tz: 'Atlantic/Reykjavik' };
  const day = dayFromIso('2026-06-17');
  assert.equal(formatMoment(sunset(day, reykjavik)), '2026-06-18 00:02');
  assert.equal(onahOfTime(day + 1, '00:01', reykjavik), onahIndex(day, 'day'));
  assert.equal(onahOfTime(day + 1, '00:02', reykjavik), onahIndex(day + 1, 'night'));
  assert.equal(onahOfTime(day, '23:30', reykjavik), onahIndex(day, 'day'));
});

test('the minute of sunset or sunrise already belongs to the next onah', () => {
  const day = dayFromIso('2028-01-19');
  const set = sunset(day, newYork);
  const rise = sunrise(day, newYork);
  const time = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  assert.equal(onahOfTime(day, time(set.minutes), newYork), onahIndex(day + 1, 'night'));
  assert.equal(onahOfTime(day, time(set.minutes - 1), newYork), onahIndex(day, 'day'));
  assert.equal(onahOfTime(day, time(rise.minutes), newYork), onahIndex(day, 'day'));
  assert.equal(onahOfTime(day, time(rise.minutes - 1), newYork), onahIndex(day, 'night'));
  assert.equal(onahOfTime(day, '00:00', newYork), onahIndex(day, 'night'));
});

test('holidays fall on their known civil dates', () => {
  const keys = (iso: string, place: HolidayPlace): string[] => holidaysOn(dayFromIso(iso), place).map((h) => h.key);
  assert.deepEqual(keys('2026-09-12', 'israel'), ['roshHashana']);
  assert.deepEqual(keys('2026-09-14', 'israel'), ['fastGedalia']);
  assert.deepEqual(keys('2026-09-21', 'israel'), ['yomKippur']);
  assert.deepEqual(keys('2026-10-03', 'israel'), ['sheminiAtzeret', 'simchatTorah']);
  assert.deepEqual(keys('2026-10-04', 'israel'), []);
  assert.deepEqual(keys('2026-10-04', 'diaspora'), ['simchatTorah']);
  assert.deepEqual(keys('2026-09-27', 'israel'), ['cholHamoedSukkot']);
  assert.deepEqual(keys('2026-09-27', 'diaspora'), ['sukkot']);
  assert.deepEqual(keys('2026-09-27', 'both'), ['cholHamoedSukkot', 'sukkot']);
  assert.deepEqual(keys('2026-07-23', 'israel'), ['tishaBeav']);
  assert.deepEqual(keys('2026-03-03', 'israel'), ['purim']);
  // Chanukah lasts eight days whether Kislev has 29 or 30.
  for (let year = 5780; year < 5800; year++) {
    const start = dayFromHebrew(year, 9, 25);
    const days = Array.from({ length: 12 }, (_, i) => start - 2 + i).filter((d) => holidaysOn(d, 'israel').some((h) => h.key === 'chanukah'));
    assert.deepEqual(days, Array.from({ length: 8 }, (_, i) => start + i), String(year));
  }
  // 9 Av on Shabbat is kept on Sunday.
  assert.equal(isoFromDay(tishaBeavObserved(5782)), '2022-08-07');
});
