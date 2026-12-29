import type { ComponentChildren } from 'preact';
import { Icon } from '../../ui/icons.tsx';

/** Items under a title that opens and closes. `open` sets the state when it changes; tapping still works in between. */
export function Group({ title, count, countLabel, open, children }: {
  title: string; count: string; countLabel?: string; open: boolean; children: ComponentChildren;
}) {
  return (
    <details class="group" open={open}>
      <summary>
        <h3>{title}</h3>
        <span class="group-count num" aria-hidden={countLabel ? true : undefined}>{count}</span>
        {countLabel && <span class="visually-hidden">{countLabel}</span>}
        <Icon name="chevron" size={18} />
      </summary>
      {children}
    </details>
  );
}
