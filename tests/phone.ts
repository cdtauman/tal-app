/**
 * The phone under `native.ts`: it answers the calls of the Capacitor plugins as Android does, so the real file is checked.
 * Import it before `native.ts`.
 *
 * The files behave as in the library the plugins use (ion-android-filesystem 2.0.0): `rename` deletes the target first.
 */
import { randomBytes } from 'node:crypto';

type Call = Record<string, unknown>;

export class Crash extends Error {}

export const phone = {
  /** Every file, by folder and path: `DATA/vault.json`. */
  files: new Map<string, string>(),
  /** Called before every step that touches a file; throwing here is a failure of the phone. */
  before: (_step: string, _file: string): void => undefined,
  calls: [] as { plugin: string; method: string; options: Call }[],
  /** What the share sheet does until it is closed. */
  share: async (_files: readonly string[]): Promise<void> => undefined,
  deviceKey: 'key 1',
  /** The code with which the key store refuses, when it does. */
  keyError: null as string | null,
  reset(): void {
    this.files.clear();
    this.before = () => undefined;
    this.share = async () => undefined;
    this.keyError = null;
    this.calls.length = 0;
  },
};

const missing = (): Error => Object.assign(new Error('File does not exist'), { code: 'OS-PLUG-FILE-0008' });
const at = (folder: unknown, path: unknown): string => `${String(folder)}/${String(path)}`;

function step(name: string, file: string): void {
  phone.before(name, file);
}

function read(file: string): string {
  step('read', file);
  const text = phone.files.get(file);
  if (text === undefined) throw missing();
  return text;
}

/** A write is not one step: a crash in the middle leaves a part of the text. */
function write(file: string, text: string): void {
  step('write', file);
  phone.files.set(file, text.slice(0, Math.floor(text.length / 2)));
  step('write end', file);
  phone.files.set(file, text);
}

const plugins: Record<string, Record<string, (o: Call) => unknown>> = {
  Filesystem: {
    readFile: (o) => ({ data: read(at(o.directory, o.path)) }),
    writeFile: (o) => {
      write(at(o.directory, o.path), String(o.data));
      return { uri: `file:///${at(o.directory, o.path)}` };
    },
    rename: (o) => {
      const from = at(o.directory, o.from);
      const to = at(o.toDirectory ?? o.directory, o.to);
      const text = phone.files.get(from);
      if (text === undefined) throw missing();
      step('delete', to);
      phone.files.delete(to);
      step('move', from);
      phone.files.delete(from);
      phone.files.set(to, text);
    },
    deleteFile: (o) => {
      const file = at(o.directory, o.path);
      step('delete', file);
      if (!phone.files.delete(file)) throw missing();
    },
    readdir: (o) => {
      const folder = `${at(o.directory, o.path)}/`;
      const inside = [...phone.files.keys()].filter((f) => f.startsWith(folder));
      if (inside.length === 0) throw missing();
      const names = new Set(inside.map((f) => f.slice(folder.length).split('/')[0]!));
      return { files: [...names].map((name) => ({ name, type: phone.files.has(folder + name) ? 'file' : 'directory' })) };
    },
    rmdir: (o) => {
      const folder = `${at(o.directory, o.path)}/`;
      const inside = [...phone.files.keys()].filter((f) => f.startsWith(folder));
      if (inside.length === 0) throw missing();
      for (const file of inside) phone.files.delete(file);
    },
  },
  TalNative: {
    deviceSeal: (o) => ({ sealed: JSON.stringify([phone.deviceKey, o.plain]) }),
    deviceOpen: (o) => {
      if (phone.keyError) throw Object.assign(new Error('The device key failed'), { code: phone.keyError });
      const [key, plain] = JSON.parse(String(o.sealed)) as [string, string];
      if (key !== phone.deviceKey) throw Object.assign(new Error('The device key failed'), { code: 'KEY_GONE' });
      return { plain };
    },
    destroyKeys: () => {
      step('destroy key', '');
      phone.deviceKey = randomBytes(8).toString('hex');
    },
    // Our own file steps (`VaultFiles.java`): a missing file is an answer, anything else that goes wrong is an error.
    readFile: (o) => {
      const file = at('DATA', o.name);
      step('read', file);
      const text = phone.files.get(file);
      return text === undefined ? { exists: false } : { exists: true, text };
    },
    writeFile: (o) => write(at('DATA', o.name), String(o.text)),
    moveFile: (o) => {
      const from = at('DATA', o.from);
      const text = phone.files.get(from);
      if (text === undefined) throw missing();
      step('move', from);
      phone.files.delete(from);
      phone.files.set(at('DATA', o.to), text);
    },
    deleteFile: (o) => {
      step('delete', at('DATA', o.name));
      phone.files.delete(at('DATA', o.name));
    },
  },
  Share: {
    share: async (o) => {
      await phone.share((o.files as string[] | undefined) ?? []);
      return {};
    },
  },
  LocalNotifications: {
    getPending: () => ({ notifications: [] }),
  },
};

Object.assign(globalThis, {
  androidBridge: {},
  Capacitor: {
    PluginHeaders: Object.entries(plugins).map(([name, methods]) => ({
      name, methods: Object.keys(methods).map((method) => ({ name: method, rtype: 'promise' })),
    })),
    nativePromise: async (plugin: string, method: string, options: Call = {}) => {
      phone.calls.push({ plugin, method, options });
      return plugins[plugin]![method]!(options);
    },
  },
});
