/**
 * One step back. A step keeps only what it changed itself, item by item, and not a copy of all the records:
 * things are also saved without a step (a contact added while writing a message, a tick in a list),
 * and going back to a copy would delete them.
 */
import type { AppData } from './model.ts';

/** What an undo step will reverse; the interface turns it into a sentence. */
export type UndoLabel =
  | 'addSighting' | 'editSighting' | 'deleteSighting' | 'addHefsek' | 'editHefsek' | 'deleteHefsek' | 'answerPattern'
  | 'addNote' | 'editNote' | 'deleteNote' | 'addCustomOnah' | 'deleteCustomOnah' | 'markCheck'
  | 'addObservation' | 'editObservation' | 'deleteObservation' | 'resetChecklist' | 'importHistory'
  | 'addResource' | 'editResource' | 'deleteResource' | 'deleteContact';

const LISTS = ['cycles', 'notes', 'customOnot', 'checks', 'observations', 'checklistDone', 'contacts', 'resources'] as const;
type ListName = (typeof LISTS)[number];
/** The ticks are ids, and every other list is of items with an id. */
type Item = string | { id: string };
type Lists = Record<ListName, readonly Item[]>;

interface Reversal {
  /** Ids of items the step added. */
  added: string[];
  /** Items the step changed or deleted, as they were, each with its place in the list. */
  before: { at: number; item: Item }[];
}

export interface UndoStep {
  label: UndoLabel;
  /** The civil date the action was about, when it had one. */
  date?: string;
  /** Milliseconds since the Unix epoch. */
  at: number;
  back: Partial<Record<ListName, Reversal>>;
}

const idOf = (item: Item): string => (typeof item === 'string' ? item : item.id);

function reversal(before: readonly Item[], after: readonly Item[]): Reversal | null {
  const now = new Map(after.map((item) => [idOf(item), JSON.stringify(item)]));
  const old = new Set(before.map(idOf));
  const back: Reversal = {
    added: after.map(idOf).filter((id) => !old.has(id)),
    before: before.flatMap((item, at) => (now.get(idOf(item)) === JSON.stringify(item) ? [] : [{ at, item: structuredClone(item) }])),
  };
  return back.added.length + back.before.length > 0 ? back : null;
}

function differences(before: Lists, after: Lists, only: readonly ListName[] = LISTS): UndoStep['back'] {
  const back: UndoStep['back'] = {};
  for (const name of only) {
    const r = reversal(before[name], after[name]);
    if (r) back[name] = r;
  }
  return back;
}

const lists = (data: Readonly<AppData>): Lists => data as unknown as Lists;

export const stepBetween = (label: UndoLabel, before: Readonly<AppData>, after: Readonly<AppData>, date?: string): UndoStep => ({
  label, at: Date.now(), back: differences(lists(before), lists(after)), ...(date ? { date } : {}),
});

function goBack(list: readonly Item[], { added, before }: Reversal): Item[] {
  const gone = new Set([...added, ...before.map(({ item }) => idOf(item))]);
  const out = list.filter((item) => !gone.has(idOf(item)));
  // From the first place to the last, so that each one finds its place among those that stood before it.
  for (const { at, item } of before) out.splice(at, 0, structuredClone(item));
  return out;
}

/** The data without the step. Whatever the step did not touch stays as it is now. */
export function without(step: UndoStep, data: Readonly<AppData>): AppData {
  const out = { ...data } as Record<ListName, unknown>;
  for (const name of LISTS) {
    const r = step.back[name];
    if (r) out[name] = goBack(lists(data)[name], r);
  }
  return out as unknown as AppData;
}

// --- Steps saved by version 0.5.0 and earlier: each one with a copy of all the records as they were before it ---------

interface OldStep extends Omit<UndoStep, 'back'> {
  before: Lists;
}

const LIST_OF: Record<UndoLabel, ListName> = {
  addSighting: 'cycles', editSighting: 'cycles', deleteSighting: 'cycles', addHefsek: 'cycles', editHefsek: 'cycles',
  deleteHefsek: 'cycles', answerPattern: 'cycles', importHistory: 'cycles',
  addNote: 'notes', editNote: 'notes', deleteNote: 'notes', addCustomOnah: 'customOnot', deleteCustomOnah: 'customOnot',
  markCheck: 'checks', addObservation: 'observations', editObservation: 'observations', deleteObservation: 'observations',
  resetChecklist: 'checklistDone', addResource: 'resources', editResource: 'resources', deleteResource: 'resources',
  deleteContact: 'contacts',
};

export function readSteps(saved: readonly (UndoStep | OldStep)[], data: Readonly<AppData>): UndoStep[] {
  return saved.map((step, i) => {
    if ('back' in step) return step;
    const { before, ...rest } = step;
    const next = saved[i + 1];
    const after = next && 'before' in next ? next.before : lists(data);
    const name = LIST_OF[step.label];
    const back = differences(before, after, [name]);
    // These lists also change without a step, so what was added to them between the two copies is not of this step.
    if (name === 'contacts' || name === 'checklistDone') back[name]?.added.splice(0);
    return { ...rest, back };
  });
}
