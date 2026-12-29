import type { VestotView } from '../../ui/nav.ts';

export function VestotScreen({ view }: { view: VestotView }) {
  return <div class="content">{view}</div>;
}
