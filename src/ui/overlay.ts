/** Open sheets and pages, so that the phone's back button closes the newest one first. */
const closers: (() => void)[] = [];

export function pushOverlay(close: () => void): () => void {
  closers.push(close);
  return () => {
    const at = closers.lastIndexOf(close);
    if (at >= 0) closers.splice(at, 1);
  };
}

export function closeTopOverlay(): boolean {
  const close = closers[closers.length - 1];
  if (!close) return false;
  close();
  return true;
}

export const overlayCount = (): number => closers.length;
