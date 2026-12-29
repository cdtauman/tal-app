/** Rules of the directory: categories, links and search. Every entry in it was typed by the user. */
import type { ResourceEntry } from '../../core/model.ts';

export const CATEGORIES = [
  'fertility', 'womensHealth', 'pregnancyLoss', 'birth', 'mikveh', 'mentalHealth', 'marriage', 'crisis', 'bereavement', 'family', 'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** An entry from a file may name a category this version does not have. */
export const categoryOf = (entry: ResourceEntry): Category => CATEGORIES.find((c) => c === entry.category) ?? 'other';

/** The address to open, or null when it is not a plain web address. `https://` is added when no scheme was typed. */
export function websiteLink(text: string): string | null {
  const typed = text.trim();
  // A colon followed by digits is a port, as in example.org:8080.
  const hasScheme = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(typed);
  if (hasScheme && !/^https?:\/\//i.test(typed)) return null;
  try {
    const url = new URL(hasScheme ? typed : `https://${typed}`);
    return url.hostname.includes('.') && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** A link that opens the dialler, or null when the text is not a phone number. */
export function phoneLink(text: string): string | null {
  if (!/^[\d\s()+*#./-]+$/.test(text) || text.replace(/\D/g, '').length < 3) return null;
  return `tel:${text.replace(/[^\d+*#]/g, '').replaceAll('#', '%23')}`;
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Whether every word of the search is somewhere in the entry. Accents, vowel points and dashes in numbers do not matter. */
export function matches(entry: ResourceEntry, categoryName: string, search: string): boolean {
  const digits = entry.phones.map((p) => p.replace(/\D/g, ''));
  const all = plain([entry.name, entry.description, entry.contact, entry.website, categoryName, ...entry.phones, ...digits].join('\n'));
  const typed = plain(search).trim();
  const number = /^[\d\s()+./-]+$/.test(typed) ? typed.replace(/\D/g, '') : '';
  return typed.split(/\s+/).every((word) => all.includes(word)) || (number !== '' && digits.some((d) => d.includes(number)));
}
