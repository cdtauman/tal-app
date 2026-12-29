/** Small pieces shared by the settings pages and the first-run setup. */
import type { ComponentChildren } from 'preact';
import { sunrise, sunset, timeFromMinutes, todayIn, type GeoLocation } from '../../../engine/src/index.ts';
import { fill, texts } from '../../i18n/index.ts';
import { locationStrings } from '../../i18n/strings/location.ts';
import { Icon } from '../../ui/icons.tsx';

/** A row that opens its content in place. The parent decides how many may be open. */
export function Fold({ title, value, open, onToggle, children }: {
  title: string; value?: string; open: boolean; onToggle: () => void; children: ComponentChildren;
}) {
  return (
    <div class={`fold ${open ? 'is-open' : ''}`}>
      <button type="button" class="row" aria-expanded={open} onClick={onToggle}>
        <span class="row-text">
          <span class="row-title">{title}</span>
          {value && <span class="row-value">{value}</span>}
        </span>
        <Icon name="chevron" size={18} />
      </button>
      {open && <div class="fold-body">{children}</div>}
    </div>
  );
}

/** Starts with a left-to-right mark, so that a minus sign stays before its number in Hebrew. */
export const coordinatesText = (l: GeoLocation): string => `\u200e${l.lat.toFixed(3)}, ${l.lon.toFixed(3)}`;

/** Sunrise and sunset today, as a check on the coordinates and the time zone. Null where the sun does not set. */
export function sunLine(location: GeoLocation): string | null {
  try {
    const today = todayIn(location.tz);
    return fill(texts(locationStrings).sunToday, {
      rise: timeFromMinutes(sunrise(today, location).minutes),
      set: timeFromMinutes(sunset(today, location).minutes),
    });
  } catch {
    return null;
  }
}
