/**
 * Keeping one file safely, made of two: the file itself, and the next version while it is being written.
 *
 * "There is no file" is said only when both are surely missing, because the answer makes the app start an empty one.
 */
export interface FileSteps {
  /** null only when the phone says that there is no such file. Anything else that goes wrong is thrown. */
  read(name: string): Promise<string | null>;
  /** Returns after the text is on the disk, not only on its way there. */
  write(name: string, text: string): Promise<void>;
  /** In one step: the target is either the old file or the new one, and is never missing. */
  move(from: string, to: string): Promise<void>;
  /** A file that is not there is not an error. */
  remove(name: string): Promise<void>;
}

const FILE = 'vault.json';
const NEXT = 'vault.next.json';

function whole(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export const vaultFile = (steps: FileSteps) => ({
  async read(): Promise<string | null> {
    const text = await steps.read(FILE);
    if (text !== null && whole(text)) return text;
    const next = await steps.read(NEXT);
    if (next === null || !whole(next)) return text ?? next;
    // The only good copy. It takes its place now, because the next save begins by writing over it.
    await steps.move(NEXT, FILE);
    return next;
  },
  async write(text: string): Promise<void> {
    await steps.write(NEXT, text);
    await steps.move(NEXT, FILE);
  },
  async remove(): Promise<void> {
    // An older copy that stays alone would come back as if nothing had been deleted, so the file itself goes last.
    await steps.remove(NEXT);
    await steps.remove(FILE);
  },
});
