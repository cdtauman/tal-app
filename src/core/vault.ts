/**
 * The encrypted file on the device.
 *
 * A random data key encrypts the content. The data key itself is kept encrypted:
 * - without a code: by a key that never leaves this device;
 * - with a code: by a key derived from the code, and then by the device key as well,
 *   so the file alone is not enough to guess the code elsewhere;
 * - with a fingerprint: one more copy, by a device key that opens only after a fingerprint.
 */
import type { Platform } from '../platform/platform.ts';
import {
  fromBytes, importKey, open, openWithCode, randomBytes, seal, sealWithCode, toBytes, type Bytes, type CodeSealed,
  type Sealed,
} from './crypto.ts';

interface VaultFile {
  v: 1;
  key: { type: 'device'; sealed: string } | { type: 'code'; sealed: string; biometric?: string };
  content: Sealed;
}

export type VaultState = 'missing' | 'open' | 'locked';

export class WrongCodeError extends Error {
  constructor() {
    super('The code does not match');
    this.name = 'WrongCodeError';
  }
}

export class DamagedVaultError extends Error {
  constructor(cause: unknown) {
    super('The saved file cannot be read', { cause });
    this.name = 'DamagedVaultError';
  }
}

/** The phone's key store did not answer now. This says nothing about the file, so the file is not called damaged. */
const mayPass = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 'KEY';

export class Vault {
  private readonly platform: Platform;
  private file: VaultFile | null = null;
  private rawKey: Bytes | null = null;
  private key: CryptoKey | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(platform: Platform) {
    this.platform = platform;
  }

  get hasCode(): boolean {
    return this.file?.key.type === 'code';
  }

  get hasBiometric(): boolean {
    return this.file?.key.type === 'code' && this.file.key.biometric !== undefined;
  }

  /** Reads the file. When no code is set it is also unlocked. */
  async load(): Promise<VaultState> {
    const text = await this.platform.readVault();
    if (text === null) return 'missing';
    try {
      this.file = JSON.parse(text) as VaultFile;
      if (this.file.v !== 1) throw new Error('Unknown version');
      if (this.file.key.type === 'code') return 'locked';
      await this.useKey(await this.platform.deviceOpen(this.file.key.sealed));
      return 'open';
    } catch (e) {
      if (mayPass(e)) throw e;
      throw new DamagedVaultError(e);
    }
  }

  private async useKey(raw: Bytes): Promise<void> {
    this.rawKey = raw;
    this.key = await importKey(raw);
  }

  async create(content: string): Promise<void> {
    const raw = randomBytes(32);
    await this.useKey(raw);
    this.file = {
      v: 1,
      key: { type: 'device', sealed: await this.platform.deviceSeal(raw) },
      content: await seal(this.key!, toBytes(content)),
    };
    await this.platform.writeVault(JSON.stringify(this.file));
  }

  async unlockWithCode(code: string): Promise<void> {
    const key = this.file?.key;
    if (key?.type !== 'code') return;
    let inner: CodeSealed;
    try {
      inner = JSON.parse(fromBytes(await this.platform.deviceOpen(key.sealed))) as CodeSealed;
    } catch (e) {
      if (mayPass(e)) throw e;
      throw new DamagedVaultError(e);
    }
    let raw: Bytes;
    try {
      raw = await openWithCode(code, inner);
    } catch {
      throw new WrongCodeError();
    }
    await this.useKey(raw);
  }

  async unlockWithBiometric(prompt: string, cancel: string): Promise<void> {
    const key = this.file?.key;
    if (key?.type !== 'code' || !key.biometric) throw new Error('No fingerprint was set');
    await this.useKey(await this.platform.biometricOpen(key.biometric, prompt, cancel));
  }

  lock(): void {
    if (!this.hasCode) return;
    this.rawKey = null;
    this.key = null;
  }

  async read(): Promise<string> {
    if (!this.file || !this.key) throw new Error('The vault is locked');
    try {
      return fromBytes(await open(this.key, this.file.content));
    } catch (e) {
      throw new DamagedVaultError(e);
    }
  }

  /** Writes run one after another, so an older version never replaces a newer one. */
  save(content: string): Promise<void> {
    const key = this.key;
    if (!key) return Promise.reject(new Error('The vault is locked'));
    return this.enqueue(async () => {
      if (!this.file) throw new Error('No vault');
      this.file = { ...this.file, content: await seal(key, toBytes(content)) };
      await this.platform.writeVault(JSON.stringify(this.file));
    });
  }

  private enqueue(run: () => Promise<void>): Promise<void> {
    const next = this.queue.then(run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** null removes the code. Changing the code also removes the fingerprint copy. */
  async setCode(code: string | null): Promise<void> {
    const raw = this.rawKey;
    if (!raw) throw new Error('The vault is locked');
    const key: VaultFile['key'] =
      code === null
        ? { type: 'device', sealed: await this.platform.deviceSeal(raw) }
        : { type: 'code', sealed: await this.platform.deviceSeal(toBytes(JSON.stringify(await sealWithCode(code, raw)))) };
    await this.replaceKey(key);
  }

  async setBiometric(on: boolean, prompt: string): Promise<void> {
    const key = this.file?.key;
    if (key?.type !== 'code' || !this.rawKey) throw new Error('A code is needed first');
    const { biometric: _old, ...rest } = key;
    await this.replaceKey(on ? { ...rest, biometric: await this.platform.biometricSeal(this.rawKey, prompt) } : rest);
  }

  private replaceKey(key: VaultFile['key']): Promise<void> {
    return this.enqueue(async () => {
      if (!this.file) throw new Error('No vault');
      this.file = { ...this.file, key };
      await this.platform.writeVault(JSON.stringify(this.file));
    });
  }

  async destroy(): Promise<void> {
    await this.queue;
    await this.platform.deleteVault();
    await this.platform.destroyDeviceKey();
    this.file = null;
    this.rawKey = null;
    this.key = null;
  }
}
