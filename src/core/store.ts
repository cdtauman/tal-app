/** The open data, its undo list, and saving. The interface reads it through `useStore`. */
import { useEffect, useState } from 'preact/hooks';
import { minhagById, type EngineResult } from '../../engine/src/index.ts';
import type { Platform } from '../platform/platform.ts';
import { openWithCode, sealWithCode, toBytes, fromBytes, type CodeSealed } from './crypto.ts';
import { computeHistory, pastImmersions, sortCycles, type Computed } from './history.ts';
import { emptyData, type AppData, type Lang, type Settings } from './model.ts';
import { Vault } from './vault.ts';

/** What an undo step will reverse; the interface turns it into a sentence. */
export type UndoLabel =
  | 'addSighting' | 'editSighting' | 'deleteSighting' | 'addHefsek' | 'editHefsek' | 'deleteHefsek' | 'answerPattern'
  | 'addNote' | 'editNote' | 'deleteNote' | 'addCustomOnah' | 'deleteCustomOnah' | 'markCheck'
  | 'addObservation' | 'editObservation' | 'deleteObservation' | 'resetChecklist' | 'importHistory'
  | 'addResource' | 'editResource' | 'deleteResource' | 'deleteContact';

type Undoable = Omit<AppData, 'version' | 'settings' | 'welcomed'>;

export interface UndoStep {
  label: UndoLabel;
  /** The civil date the action was about, when it had one. */
  date?: string;
  /** Milliseconds since the Unix epoch. */
  at: number;
  before: Undoable;
}

const UNDO_LIMIT = 20;

const undoable = ({ version: _v, settings: _s, welcomed: _w, ...rest }: AppData): Undoable => rest;

interface Saved {
  data: AppData;
  undo: UndoStep[];
}

export interface BackupFile {
  app: 'tal';
  backup: 1;
  createdAt: string;
  sealed: CodeSealed;
}

export type Phase = 'loading' | 'locked' | 'ready' | 'damaged';

export class NotABackupError extends Error {}

export class Store {
  readonly platform: Platform;
  readonly vault: Vault;
  phase: Phase = 'loading';
  saveFailed = false;
  private current: AppData;
  private steps: UndoStep[] = [];
  private computed: Computed | null = null;
  private immersions: ReadonlyMap<string, number> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(platform: Platform, language: Lang) {
    this.platform = platform;
    this.vault = new Vault(platform);
    // Placeholder values; the first run asks for a custom before anything is calculated.
    this.current = emptyData(language, structuredClone(minhagById('willig').settings));
  }

  get data(): Readonly<AppData> {
    return this.current;
  }
  get settings(): Readonly<Settings> {
    return this.current.settings;
  }
  get undoSteps(): readonly UndoStep[] {
    return this.steps;
  }
  /** Calculated once per change. */
  get calculation(): Computed {
    const { cycles, settings } = this.current;
    this.computed ??= computeHistory(cycles, settings.rules, settings.manualMode);
    return this.computed;
  }
  get result(): EngineResult {
    return this.calculation.result;
  }

  /** The immersion nights of the sightings before the latest one, by the id of the sighting. */
  get pastImmersions(): ReadonlyMap<string, number> {
    const { cycles, settings } = this.current;
    this.immersions ??= pastImmersions(cycles, settings.rules, settings.manualMode);
    return this.immersions;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    this.computed = null;
    this.immersions = null;
    for (const listener of [...this.listeners]) listener();
  }

  async start(): Promise<void> {
    try {
      const state = await this.vault.load();
      if (state === 'missing') {
        await this.vault.create(this.serialize());
        this.phase = 'ready';
      } else if (state === 'locked') {
        this.phase = 'locked';
      } else {
        await this.readVault();
      }
    } catch (e) {
      console.error(e);
      this.phase = 'damaged';
    }
    this.changed();
  }

  private async readVault(): Promise<void> {
    const saved = JSON.parse(await this.vault.read()) as Saved;
    this.adopt(saved.data);
    this.steps = saved.undo;
    this.phase = 'ready';
  }

  /** Fills in anything a file from an earlier version lacks. */
  private adopt(data: AppData): void {
    if (data.version !== 1) throw new Error('Unknown data version');
    const fresh = emptyData(data.settings.language, data.settings.rules);
    const reminders = { ...fresh.settings.reminders, ...data.settings.reminders };
    reminders.times = { ...fresh.settings.reminders.times, ...data.settings.reminders?.times };
    this.current = { ...fresh, ...data, settings: { ...fresh.settings, ...data.settings, reminders } };
  }

  async unlock(code: string): Promise<void> {
    await this.vault.unlockWithCode(code);
    await this.readVault();
    this.changed();
  }

  async unlockWithBiometric(prompt: string, cancel: string): Promise<void> {
    await this.vault.unlockWithBiometric(prompt, cancel);
    await this.readVault();
    this.changed();
  }

  /** Forgets the open data. Only possible when a code is set. */
  lock(): void {
    if (!this.vault.hasCode || this.phase !== 'ready') return;
    const { language, theme, textSize } = this.current.settings;
    this.vault.lock();
    const blank = emptyData(language, this.current.settings.rules);
    this.current = { ...blank, settings: { ...blank.settings, theme, textSize } };
    this.steps = [];
    this.phase = 'locked';
    this.changed();
  }

  private serialize(): string {
    return JSON.stringify({ data: this.current, undo: this.steps } satisfies Saved);
  }

  private persist(): void {
    this.vault.save(this.serialize()).then(
      () => {
        if (!this.saveFailed) return;
        this.saveFailed = false;
        this.changed();
      },
      (e: unknown) => {
        console.error(e);
        this.saveFailed = true;
        this.changed();
      },
    );
  }

  /** Changes records. The step can be undone. */
  record(label: UndoLabel, change: (draft: AppData) => void, date?: string): void {
    const draft = structuredClone(this.current);
    change(draft);
    draft.cycles = sortCycles(draft.cycles);
    const step: UndoStep = { label, at: Date.now(), before: undoable(this.current), ...(date ? { date } : {}) };
    this.steps = [...this.steps, step].slice(-UNDO_LIMIT);
    this.current = draft;
    this.persist();
    this.changed();
  }

  /** Changes that are not part of the history, such as settings. */
  update(change: (draft: AppData) => void): void {
    const draft = structuredClone(this.current);
    change(draft);
    this.current = draft;
    this.persist();
    this.changed();
  }

  updateSettings(change: Partial<Settings>): void {
    this.update((d) => Object.assign(d.settings, structuredClone(change)));
  }

  undo(): UndoStep | null {
    const step = this.steps[this.steps.length - 1];
    if (!step) return null;
    this.steps = this.steps.slice(0, -1);
    // Ticks on the checklist are not undo steps, so another step must not take them back.
    const { checklistDone } = step.label === 'resetChecklist' ? step.before : this.current;
    this.current = { ...this.current, ...step.before, checklistDone };
    this.persist();
    this.changed();
    return step;
  }

  /** An encrypted copy of all the data. The code is separate from the lock code and cannot be recovered. */
  async exportBackup(code: string): Promise<string> {
    const file: BackupFile = {
      app: 'tal',
      backup: 1,
      createdAt: new Date().toISOString(),
      sealed: await sealWithCode(code, toBytes(JSON.stringify(this.current))),
    };
    return JSON.stringify(file);
  }

  /** Reads a backup without applying it, so the interface can show what it holds first. */
  async readBackup(text: string, code: string): Promise<AppData> {
    let file: BackupFile;
    try {
      file = JSON.parse(text) as BackupFile;
    } catch {
      throw new NotABackupError('Not a backup file');
    }
    if (file?.app !== 'tal' || file.backup !== 1 || !file.sealed) throw new NotABackupError('Not a backup file');
    return JSON.parse(fromBytes(await openWithCode(code, file.sealed))) as AppData;
  }

  applyBackup(data: AppData): void {
    this.adopt(data);
    this.steps = [];
    this.persist();
    this.changed();
  }

  /** Deletes everything, including scheduled reminders and the keys, and starts empty. */
  async eraseAll(): Promise<void> {
    const { language } = this.current.settings;
    await this.platform.scheduleReminders([]);
    await this.vault.destroy();
    this.current = emptyData(language, structuredClone(minhagById('willig').settings));
    this.steps = [];
    await this.vault.create(this.serialize());
    this.phase = 'ready';
    this.changed();
  }
}

let shared: Store | null = null;

export function setStore(store: Store): void {
  shared = store;
}

export function getStore(): Store {
  if (!shared) throw new Error('The store is not ready');
  return shared;
}

/** The store, re-rendering the component after every change. */
export function useStore(): Store {
  const store = getStore();
  const [, refresh] = useState(0);
  useEffect(() => store.subscribe(() => refresh((n) => n + 1)), [store]);
  return store;
}
