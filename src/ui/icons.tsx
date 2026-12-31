/** Line icons drawn for this app, on a 24-unit grid. */
import type { SVGAttributes } from 'preact';

const PATHS = {
  calendar: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4',
  list: 'M4 7h2M4 12h2M4 17h2M9 7h11M9 12h11M9 17h11',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  book: 'M12 6.5c-2-1.3-4.7-1.8-8-1.5v13c3.3-.3 6 .2 8 1.5 2-1.3 4.7-1.8 8-1.5V5c-3.3-.3-6 .2-8 1.5zM12 6.5v13',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5v-5M9 19.5v-5',
  chevron: 'M9 5l7 7-7 7',
  more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3',
  bell: 'M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15zM10 20.5h4',
  pin: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0113 0c0 5-6.5 11-6.5 11zM12 12.2a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  search: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20',
  share: 'M12 15V4M8 7.5L12 4l4 3.5M5 12v8h14v-8',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  pencil: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  info: 'M12 20.5a8.5 8.5 0 100-17 8.5 8.5 0 000 17zM12 11v5.5M12 7.8v.01',
  star: 'M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6L4 9.8l5.6-.6z',
  drop: 'M12 3.5s6 6.4 6 10.7a6 6 0 01-12 0C6 9.9 12 3.5 12 3.5z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, ...rest }: { name: IconName; size?: number } & SVGAttributes<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width={name === 'more' ? 2.8 : 1.7}
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class={`icon icon-${name}`} {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
