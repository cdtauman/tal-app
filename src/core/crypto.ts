/** Small wrappers over WebCrypto. AES-256-GCM for data, PBKDF2-SHA-256 for codes typed by the user. */
export type Bytes = Uint8Array<ArrayBuffer>;

export interface Sealed {
  iv: string;
  data: string;
}

export interface CodeSealed extends Sealed {
  salt: string;
  iterations: number;
}

export const CODE_ITERATIONS = 600_000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const toBytes = (text: string): Bytes => encoder.encode(text) as Bytes;
export const fromBytes = (bytes: Uint8Array): string => decoder.decode(bytes);

export function randomBytes(length: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(text: string): Bytes {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

export const importKey = (raw: Bytes): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function seal(key: CryptoKey, plain: Bytes): Promise<Sealed> {
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

/** Throws when the key is wrong or the content was altered. */
export async function open(key: CryptoKey, sealed: Sealed): Promise<Bytes> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(sealed.iv) }, key, fromBase64(sealed.data));
  return new Uint8Array(plain);
}

async function keyFromCode(code: string, salt: Bytes, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', toBytes(code.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false,
    ['encrypt', 'decrypt'],
  );
}

export async function sealWithCode(code: string, plain: Bytes, iterations = CODE_ITERATIONS): Promise<CodeSealed> {
  const salt = randomBytes(16);
  return { salt: toBase64(salt), iterations, ...(await seal(await keyFromCode(code, salt, iterations), plain)) };
}

export async function openWithCode(code: string, sealed: CodeSealed): Promise<Bytes> {
  if (!Number.isInteger(sealed.iterations) || sealed.iterations < 1 || sealed.iterations > 10_000_000) {
    throw new RangeError('Unreasonable iteration count');
  }
  return open(await keyFromCode(code, fromBase64(sealed.salt), sealed.iterations), sealed);
}
