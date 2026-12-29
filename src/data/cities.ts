/** Finding a place by name or by position, without a network. The long list loads only when it is needed. */
import type { GeoLocation } from '../../engine/src/index.ts';
import type { Lang } from '../core/model.ts';
import { PLACES } from './places.ts';

export interface City {
  /** Hebrew name, for places entered by hand. */
  he: string | null;
  latin: string;
  /** ISO 3166 code. */
  country: string;
  lat: number;
  lon: number;
  tz: string;
  /** Normalised names to search in. */
  keys: string[];
}

/** Letters that do not split into a base letter and an accent. */
const FOLDED: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' };

/** Ignores case, accents, quotation marks and doubled yod or vav, so that spelling habits do not matter. */
export function normalise(text: string): string {
  return text
    .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[øłđðıßæœþ]/g, (c) => FOLDED[c]!)
    .replace(/[׳״'"’`´]/g, '').replace(/יי+/g, 'י').replace(/וו+/g, 'ו')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export const MAIN_CITIES: readonly City[] = PLACES.map(([he, latin, country, lat, lon, tz, also]) => ({
  he, latin, country, lat, lon, tz, keys: [he, latin, ...(also ? also.split(',') : [])].map(normalise),
}));

let loading: Promise<readonly City[]> | null = null;

/** Main cities first, then the rest, most populous first. */
export function loadCities(): Promise<readonly City[]> {
  loading ??= import('./cityData.ts').then(({ CITIES, ZONES }) => [
    ...MAIN_CITIES,
    ...CITIES.split('\n').map((line): City => {
      const [latin, country, lat, lon, zone] = line.split('|') as [string, string, string, string, string];
      return { he: null, latin, country, lat: Number(lat), lon: Number(lon), tz: ZONES[Number(zone)]!, keys: [normalise(latin)] };
    }),
  ]);
  return loading;
}

/** 0 is the best match; null is none. */
function rank(city: City, wanted: string): number | null {
  let best: number | null = null;
  for (const key of city.keys) {
    const r = key === wanted ? 0 : key.startsWith(wanted) ? 1 : ` ${key}`.includes(` ${wanted}`) ? 2 : key.includes(wanted) ? 3 : null;
    if (r !== null && (best === null || r < best)) best = r;
  }
  return best;
}

export function searchCities(cities: readonly City[], query: string, limit = 40): City[] {
  const wanted = normalise(query);
  if (!wanted) return [];
  const found: [City, number][] = [];
  for (const city of cities) {
    const r = rank(city, wanted);
    if (r !== null) found.push([city, r]);
  }
  // The sort is stable, so main and larger cities stay first within a rank.
  return found.sort((a, b) => a[1] - b[1]).slice(0, limit).map(([city]) => city);
}

export function kilometres(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * rad) / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLon - aLon) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Main cities win when they are about as close, because their names and time zones were checked by hand. */
const MAIN_CITY_ADVANTAGE_KM = 8;

export function nearestCity(cities: readonly City[], lat: number, lon: number): { city: City; km: number } | null {
  let best: { city: City; km: number } | null = null;
  let bestScore = Infinity;
  for (const city of cities) {
    const km = kilometres(lat, lon, city.lat, city.lon);
    const score = km + (city.he === null ? MAIN_CITY_ADVANTAGE_KM : 0);
    if (score < bestScore) {
      best = { city, km };
      bestScore = score;
    }
  }
  return best;
}

export const cityName = (city: City, lang: Lang): string => (lang === 'he' && city.he ? city.he : city.latin);

export const toLocation = (city: City, lang: Lang): GeoLocation => ({
  name: cityName(city, lang), lat: city.lat, lon: city.lon, tz: city.tz,
});

export const samePlace = (a: GeoLocation, b: GeoLocation): boolean => a.lat === b.lat && a.lon === b.lon && a.tz === b.tz;

/** The same place with its name in another interface language, when it is a listed city that kept its own name. */
export function renamed(location: GeoLocation, lang: Lang): GeoLocation {
  const city = MAIN_CITIES.find((c) => c.lat === location.lat && c.lon === location.lon);
  return city && (location.name === city.he || location.name === city.latin)
    ? { ...location, name: cityName(city, lang) }
    : location;
}

const countryNames = new Map<Lang, Intl.DisplayNames>();

export function countryName(code: string, lang: Lang): string {
  let names = countryNames.get(lang);
  if (!names) {
    names = new Intl.DisplayNames(lang, { type: 'region' });
    countryNames.set(lang, names);
  }
  return names.of(code) ?? code;
}
