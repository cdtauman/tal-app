/** Browser version, used for development and checks. */
import { open, seal, type Bytes, type Sealed } from '../core/crypto.ts';
import type { PermissionState, Platform, ScheduledReminder } from './platform.ts';

const DB = 'tal';
const STORE = 'keep';

function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

const read = <T>(key: string): Promise<T | undefined> => withStore('readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
const write = (key: string, value: unknown): Promise<unknown> => withStore('readwrite', (s) => s.put(value, key));
const remove = (key: string): Promise<unknown> => withStore('readwrite', (s) => s.delete(key));

/** The key is stored non-extractable: scripts can use it but cannot read it. */
async function deviceKey(): Promise<CryptoKey> {
  const present = await read<CryptoKey>('deviceKey');
  if (present) return present;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await write('deviceKey', key);
  return key;
}

const timers = new Set<ReturnType<typeof setTimeout>>();

function notify(title: string, body: string): void {
  if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
}

export function download(name: string, mime: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function pickTextFile(accept: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) resolve(null);
      else file.text().then(resolve, reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export function mailLink(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const webPlatform: Platform = {
  native: false,

  readVault: async () => (await read<string>('vault')) ?? null,
  writeVault: async (text) => void (await write('vault', text)),
  deleteVault: async () => void (await remove('vault')),

  async deviceSeal(plain: Bytes) {
    return JSON.stringify(await seal(await deviceKey(), plain));
  },
  async deviceOpen(sealed: string) {
    return open(await deviceKey(), JSON.parse(sealed) as Sealed);
  },
  destroyDeviceKey: async () => void (await remove('deviceKey')),

  biometricAvailable: async () => false,
  biometricSeal: () => Promise.reject(new Error('Not available in a browser')),
  biometricOpen: () => Promise.reject(new Error('Not available in a browser')),

  setSecureScreen: async () => undefined,
  setLightStatusIcons: async () => undefined,
  setNeutralIcon: async () => false,
  neutralIcon: async () => null,

  async reminderPermission(ask): Promise<PermissionState> {
    if (!('Notification' in window)) return 'unsupported';
    const state = ask && Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    return state === 'default' ? 'prompt' : state;
  },
  exactReminders: async () => 'granted',
  async scheduleReminders(list: readonly ScheduledReminder[]) {
    timers.forEach(clearTimeout);
    timers.clear();
    // A browser page can only remind while it is open; a day ahead is enough for that.
    for (const r of list) {
      const wait = r.at - Date.now();
      if (wait > 0 && wait < 86_400_000) timers.add(setTimeout(() => notify(r.title, r.body), wait));
    }
  },
  async testReminder(title, body) {
    setTimeout(() => notify(title, body), 3000);
  },

  shareFile: async (name, mime, content) => download(name, mime, content),
  cleanShared: async () => undefined,
  shareMessage: (text) => (navigator.share ? navigator.share({ text }) : navigator.clipboard.writeText(text)),
  async composeMail(to, subject, body) {
    window.location.href = mailLink(to, subject, body);
  },
  async print(title, html) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;inset:0';
    frame.srcdoc = html;
    await new Promise<void>((resolve) => {
      frame.onload = () => resolve();
      document.body.append(frame);
    });
    const previous = document.title;
    document.title = title;
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    document.title = previous;
    setTimeout(() => frame.remove(), 60_000);
  },
  pickTextFile,

  currentPosition: () =>
    new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        (e) => reject(new Error(e.message)),
        { timeout: 20_000, maximumAge: 600_000 },
      );
    }),
  onBackground(handler) {
    document.addEventListener('visibilitychange', () => document.hidden && handler());
  },
  onForeground(handler) {
    document.addEventListener('visibilitychange', () => !document.hidden && handler());
  },
  onBackButton: () => undefined,
};

