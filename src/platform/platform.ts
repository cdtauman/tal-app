/** What the app needs from the device. One version runs in a browser, the other inside the Android app. */
import type { Bytes } from '../core/crypto.ts';

export interface ScheduledReminder {
  /** A positive 32-bit integer, unique in the list. */
  id: number;
  /** Milliseconds since the Unix epoch. */
  at: number;
  title: string;
  body: string;
}

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface Platform {
  readonly native: boolean;

  /** null only when it is certain that there is no file. When it could not be read, the promise is rejected. */
  readVault(): Promise<string | null>;
  /** Replaces the file in one step, so a crash leaves either the old or the new version. */
  writeVault(text: string): Promise<void>;
  deleteVault(): Promise<void>;

  /** Encrypts a small secret with a key that never leaves this device. */
  deviceSeal(plain: Bytes): Promise<string>;
  /** Rejected with the code KEY when the phone could not do it now, and may on the next try. */
  deviceOpen(sealed: string): Promise<Bytes>;
  destroyDeviceKey(): Promise<void>;

  biometricAvailable(): Promise<boolean>;
  biometricSeal(plain: Bytes, prompt: string): Promise<string>;
  biometricOpen(sealed: string, prompt: string, cancel: string): Promise<Bytes>;

  /** Hides the content in the recent-apps screen and blocks screenshots. */
  setSecureScreen(on: boolean): Promise<void>;
  /** Light clock and icons at the top of the phone, for the screens that have a dark bar behind them. */
  setLightStatusIcons(on: boolean): Promise<void>;
  /** Neutral or ordinary icon and name on the home screen. Resolves false when unsupported. */
  setNeutralIcon(on: boolean): Promise<boolean>;
  neutralIcon(): Promise<boolean | null>;

  reminderPermission(ask: boolean): Promise<PermissionState>;
  /** Whether reminders may come at the exact minute. Asking opens a screen in the phone's settings. */
  exactReminders(ask: boolean): Promise<PermissionState>;
  /** Replaces everything that was scheduled before. */
  scheduleReminders(list: readonly ScheduledReminder[]): Promise<void>;
  /** Shows one notification in a few seconds. */
  testReminder(title: string, body: string): Promise<void>;

  /**
   * Opens the system share sheet. The user chooses where it goes, and may cancel.
   * It returns when the file was handed over, and the other app may still be sending it, so the file stays for a while:
   * for longer when it is `sealed`, and nobody can read it without its password.
   */
  shareFile(name: string, mime: string, content: string, sealed?: boolean): Promise<void>;
  /** Removes the shared files whose time has passed, or all of them. */
  cleanShared(all: boolean): Promise<void>;
  /** The same for a message, which a chat app can take as it is. */
  shareMessage(text: string): Promise<void>;
  /** Opens a message in the mail app, filled in. Nothing is sent until the user sends it there. */
  composeMail(to: string, subject: string, body: string): Promise<void>;
  /** Opens the print dialog, where the page can also be saved as PDF. */
  print(title: string, html: string): Promise<void>;
  /** Lets the user pick a file and returns its text, or null when cancelled. */
  pickTextFile(accept: string): Promise<string | null>;

  currentPosition(): Promise<{ lat: number; lon: number }>;
  onBackground(handler: () => void): void;
  onForeground(handler: () => void): void;
  /** The handler returns true when it used the press; otherwise the app closes. */
  onBackButton(handler: () => boolean): void;
}
