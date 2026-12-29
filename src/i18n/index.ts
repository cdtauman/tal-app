/**
 * Texts live in `strings/<area>.ts`, one object per area holding all five languages.
 * `defineStrings` makes TypeScript refuse an area with a missing or extra key in any language.
 */
import { getStore } from '../core/store.ts';
import type { Lang } from '../core/model.ts';

export const LANGUAGES: readonly { code: Lang; name: string; rtl: boolean; locale: string }[] = [
  { code: 'he', name: 'עברית', rtl: true, locale: 'he-IL' },
  { code: 'en', name: 'English', rtl: false, locale: 'en-GB' },
  { code: 'fr', name: 'Français', rtl: false, locale: 'fr-FR' },
  { code: 'es', name: 'Español', rtl: false, locale: 'es-ES' },
  { code: 'ru', name: 'Русский', rtl: false, locale: 'ru-RU' },
];

export type Texts<K extends string> = Record<Lang, Record<K, string>>;

export const defineStrings = <K extends string>(strings: Texts<K>): Texts<K> => strings;

export const languageInfo = (lang: Lang): (typeof LANGUAGES)[number] => LANGUAGES.find((l) => l.code === lang)!;

/** The interface language. Components re-render on change because they use the store. */
export const currentLang = (): Lang => getStore().settings.language;

/** Texts of one area in the interface language. */
export const texts = <K extends string>(strings: Texts<K>, lang: Lang = currentLang()): Record<K, string> => strings[lang];

/** Fills `{name}` places in a text. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

/**
 * Picks a plural form. Forms are separated by `|` in the order of the language:
 * he: one|two|many, en/es: one|many, fr: one (also 0)|many, ru: one|few|many. `{n}` is the number.
 */
export function plural(forms: string, n: number, lang: Lang = currentLang()): string {
  const list = forms.split('|');
  let i: number;
  if (lang === 'he') i = n === 1 ? 0 : n === 2 ? 1 : 2;
  else if (lang === 'fr') i = n < 2 ? 0 : 1;
  else if (lang === 'ru') {
    const tens = n % 100;
    const ones = n % 10;
    i = ones === 1 && tens !== 11 ? 0 : ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? 1 : 2;
  } else i = n === 1 ? 0 : 1;
  return fill(list[Math.min(i, list.length - 1)]!, { n });
}
