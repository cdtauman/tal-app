/** Android version. `TalNative` is our own small plugin; the rest are official Capacitor plugins. */
import { registerPlugin, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Geolocation } from '@capacitor/geolocation';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { fromBase64, toBase64 } from '../core/crypto.ts';
import { vaultFile } from './vaultFile.ts';
import { pickTextFile } from './web.ts';
import type { PermissionState, Platform } from './platform.ts';

interface TalNativePlugin {
  deviceSeal(o: { plain: string }): Promise<{ sealed: string }>;
  deviceOpen(o: { sealed: string }): Promise<{ plain: string }>;
  destroyKeys(): Promise<void>;
  readFile(o: { name: string }): Promise<{ exists: boolean; text?: string }>;
  writeFile(o: { name: string; text: string }): Promise<void>;
  moveFile(o: { from: string; to: string }): Promise<void>;
  deleteFile(o: { name: string }): Promise<void>;
  biometricAvailable(): Promise<{ available: boolean }>;
  biometricSeal(o: { plain: string; prompt: string }): Promise<{ sealed: string }>;
  biometricOpen(o: { sealed: string; prompt: string; cancel: string }): Promise<{ plain: string }>;
  setSecureScreen(o: { on: boolean }): Promise<void>;
  setNeutralIcon(o: { on: boolean }): Promise<void>;
  neutralIcon(): Promise<{ on: boolean }>;
  print(o: { title: string; html: string }): Promise<void>;
  composeMail(o: { to: string; subject: string; body: string }): Promise<void>;
}

const Native = registerPlugin<TalNativePlugin>('TalNative');

const CHANNEL = 'reminders';

/**
 * Our own steps and not those of the Filesystem plugin: it reports a file it may not look at as a missing one,
 * and its rename deletes the old file before the new one is in its place.
 */
const vault = vaultFile({
  async read(name) {
    const { exists, text } = await Native.readFile({ name });
    if (!exists) return null;
    if (text === undefined) throw new Error('The file came without its text');
    return text;
  },
  write: (name, text) => Native.writeFile({ name, text }),
  move: (from, to) => Native.moveFile({ from, to }),
  remove: (name) => Native.deleteFile({ name }),
});

/** Files handed to other apps, each in a folder named by the time at which it may be removed. */
const SHARED = 'share';
const HOUR = 3_600_000;
const KEEP_READABLE = HOUR;
const KEEP_SEALED = 24 * HOUR;

const NO_SUCH_FILE = 'OS-PLUG-FILE-0008';

/** The share sheet says when a file was handed over and never when it was sent, so time is all there is to go by. */
async function cleanShared(all: boolean): Promise<void> {
  const now = Date.now();
  const inCache = { directory: Directory.Cache };
  try {
    const { files } = await Filesystem.readdir({ path: SHARED, ...inCache });
    for (const { name, type } of files) {
      const until = Number(/^(\d+)-/.exec(name)?.[1] ?? 0);
      // A time too far ahead means that the clock of the phone was moved back.
      if (!all && until > now && until <= now + KEEP_SEALED) continue;
      const path = `${SHARED}/${name}`;
      // A file that is not in a folder was left by an earlier version.
      if (type === 'file') await Filesystem.deleteFile({ path, ...inCache });
      else await Filesystem.rmdir({ path, recursive: true, ...inCache });
    }
  } catch (e) {
    if ((e as { code?: unknown }).code !== NO_SUCH_FILE) throw e;
  }
}

const state = (value: string): PermissionState =>
  value === 'granted' ? 'granted' : value === 'denied' ? 'denied' : 'prompt';

/** Where it is not known, the reminder is scheduled without the exact minute rather than not at all. */
async function exactAllowed(): Promise<boolean> {
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
  } catch {
    return false;
  }
}

export const nativePlatform: Platform = {
  native: true,

  readVault: vault.read,
  writeVault: vault.write,
  deleteVault: vault.remove,

  deviceSeal: async (plain) => (await Native.deviceSeal({ plain: toBase64(plain) })).sealed,
  deviceOpen: async (sealed) => fromBase64((await Native.deviceOpen({ sealed })).plain),
  destroyDeviceKey: () => Native.destroyKeys(),

  biometricAvailable: async () => (await Native.biometricAvailable()).available,
  biometricSeal: async (plain, prompt) => (await Native.biometricSeal({ plain: toBase64(plain), prompt })).sealed,
  biometricOpen: async (sealed, prompt, cancel) =>
    fromBase64((await Native.biometricOpen({ sealed, prompt, cancel })).plain),

  setSecureScreen: (on) => Native.setSecureScreen({ on }),
  setLightStatusIcons: (on) =>
    SystemBars.setStyle({ style: on ? SystemBarsStyle.Dark : SystemBarsStyle.Default, bar: SystemBarType.StatusBar }),
  async setNeutralIcon(on) {
    await Native.setNeutralIcon({ on });
    return true;
  },
  neutralIcon: async () => (await Native.neutralIcon()).on,

  async reminderPermission(ask) {
    const { display } = ask ? await LocalNotifications.requestPermissions() : await LocalNotifications.checkPermissions();
    return state(display);
  },
  async exactReminders(ask) {
    const { exact_alarm } = ask ? await LocalNotifications.changeExactNotificationSetting() : await LocalNotifications.checkExactNotificationSetting();
    return state(exact_alarm);
  },
  async scheduleReminders(list) {
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length > 0) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
    if (list.length === 0) return;
    // Lock-screen content stays hidden: the channel is private.
    await LocalNotifications.createChannel({ id: CHANNEL, name: 'תזכורות', importance: 4, visibility: 0 });
    // Asking for an exact time without the permission would throw her into the phone's settings, at every opening of the app.
    const isExactNotification = await exactAllowed();
    await LocalNotifications.schedule({
      notifications: list.map((r) => ({
        id: r.id, title: r.title, body: r.body, channelId: CHANNEL, smallIcon: 'ic_stat_reminder', isExactNotification,
        schedule: { at: new Date(r.at), allowWhileIdle: true },
      })),
    });
  },
  async testReminder(title, body) {
    await LocalNotifications.createChannel({ id: CHANNEL, name: 'תזכורות', importance: 4, visibility: 0 });
    await LocalNotifications.schedule({
      notifications: [{
        id: 1, title, body, channelId: CHANNEL, smallIcon: 'ic_stat_reminder', isExactNotification: await exactAllowed(),
        schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
      }],
    });
  },

  async shareFile(name, _mime, content, sealed = false) {
    await cleanShared(false).catch((e: unknown) => console.error(e));
    // A folder of its own, so that a second file of the same name does not replace one that is still being sent.
    const until = Date.now() + (sealed ? KEEP_SEALED : KEEP_READABLE);
    const folder = `${SHARED}/${until}-${crypto.randomUUID()}`;
    try {
      const { uri } = await Filesystem.writeFile({
        path: `${folder}/${name}`, directory: Directory.Cache, data: content, encoding: Encoding.UTF8, recursive: true,
      });
      await Share.share({ title: name, files: [uri] });
    } catch (e) {
      // Nobody took it.
      await Filesystem.rmdir({ path: folder, directory: Directory.Cache, recursive: true }).catch(() => undefined);
      throw e;
    }
  },
  cleanShared,
  shareMessage: async (text) => void (await Share.share({ text })),
  composeMail: (to, subject, body) => Native.composeMail({ to, subject, body }),
  print: (title, html) => Native.print({ title, html }),
  pickTextFile,

  async currentPosition() {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 20_000, maximumAge: 600_000 });
    return { lat: p.coords.latitude, lon: p.coords.longitude };
  },
  onBackground(handler) {
    void App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) handler();
    });
  },
  onForeground(handler) {
    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) handler();
    });
  },
  onBackButton(handler) {
    void App.addListener('backButton', () => {
      if (!handler()) void App.exitApp();
    });
  },
};
