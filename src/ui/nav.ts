/** Which tab is open, and requests to open a place inside a tab. */
import { useEffect, useState } from 'preact/hooks';

export type Tab = 'calendar' | 'vestot' | 'contact' | 'resources' | 'settings';
export type VestotView = 'history' | 'onot' | 'notes' | 'statistics';

interface Place {
  tab: Tab;
  /** Changes on every visit, so that a tab starts fresh when it is opened again. */
  visit: number;
  vestotView?: VestotView;
}

let place: Place = { tab: 'calendar', visit: 0 };
const listeners = new Set<() => void>();

export function goTo(tab: Tab, vestotView?: VestotView): void {
  place = { tab, visit: place.visit + 1, ...(vestotView ? { vestotView } : {}) };
  window.scrollTo(0, 0);
  listeners.forEach((l) => l());
}

export function usePlace(): Place {
  const [, refresh] = useState(0);
  useEffect(() => {
    const l = (): void => refresh((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return place;
}

export const currentTab = (): Tab => place.tab;
