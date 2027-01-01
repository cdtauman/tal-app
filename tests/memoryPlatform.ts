/** A device kept in memory, for checks without a browser. */
import { importKey, open, randomBytes, seal, type Bytes, type Sealed } from '../src/core/crypto.ts';
import type { PermissionState, Platform, ScheduledReminder } from '../src/platform/platform.ts';

export class MemoryPlatform implements Platform {
  readonly native = false;
  file: string | null = null;
  writes = 0;
  /** Every list passed to scheduleReminders, oldest first. */
  scheduled: (readonly ScheduledReminder[])[] = [];
  fingerprintAccepted = true;
  private raw: Bytes = randomBytes(32);
  private foreground: (() => void)[] = [];
  private background: (() => void)[] = [];

  readVault = async (): Promise<string | null> => this.file;
  writeVault = async (text: string): Promise<void> => {
    this.file = text;
    this.writes++;
  };
  deleteVault = async (): Promise<void> => {
    this.file = null;
  };
  deviceSeal = async (plain: Bytes): Promise<string> => JSON.stringify(await seal(await importKey(this.raw), plain));
  deviceOpen = async (sealed: string): Promise<Bytes> => open(await importKey(this.raw), JSON.parse(sealed) as Sealed);
  destroyDeviceKey = async (): Promise<void> => {
    this.raw = randomBytes(32);
  };
  biometricAvailable = async (): Promise<boolean> => true;
  biometricSeal = (plain: Bytes): Promise<string> => this.deviceSeal(plain);
  biometricOpen = (sealed: string): Promise<Bytes> =>
    this.fingerprintAccepted ? this.deviceOpen(sealed) : Promise.reject(new Error('Cancelled'));
  setSecureScreen = async (): Promise<void> => undefined;
  setLightStatusIcons = async (): Promise<void> => undefined;
  setNeutralIcon = async (): Promise<boolean> => false;
  neutralIcon = async (): Promise<boolean | null> => null;
  reminderPermission = async (): Promise<PermissionState> => 'granted';
  exactReminders = async (): Promise<PermissionState> => 'granted';
  scheduleReminders = async (list: readonly ScheduledReminder[]): Promise<void> => {
    this.scheduled.push(list);
  };
  testReminder = async (): Promise<void> => undefined;
  shareFile = async (): Promise<void> => undefined;
  shareMessage = async (): Promise<void> => undefined;
  composeMail = async (): Promise<void> => undefined;
  print = async (): Promise<void> => undefined;
  cleanShared = async (): Promise<void> => undefined;
  /** What happens between opening the phone's list of files and the answer from it. */
  picking = async (): Promise<string | null> => null;
  pickTextFile = (): Promise<string | null> => this.picking();
  currentPosition = async (): Promise<{ lat: number; lon: number }> => ({ lat: 31.75, lon: 34.987 });
  onBackground = (handler: () => void): void => void this.background.push(handler);
  onForeground = (handler: () => void): void => void this.foreground.push(handler);
  onBackButton = (): void => undefined;

  goToBackground(): void {
    this.background.forEach((h) => h());
  }
  comeToForeground(): void {
    this.foreground.forEach((h) => h());
  }
}
