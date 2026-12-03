/**
 * Signing the catalogue's index (ADR 0137 D8): `plugins/index.json.sig` is the base64 of the raw
 * 64-byte Ed25519 signature over the exact bytes of `plugins/index.json` (88 characters, no line
 * ending), the same bytes `openssl pkeyutl -sign -rawin` makes, since Ed25519 signatures are
 * deterministic. The private key is a PKCS#8 PEM held only in the community repository's secret
 * `MSM_CATALOGUE_SIGNING_KEY`; the public key is its 32 raw bytes in base64, kept in
 * `plugins/catalogue-key.pub` and shipped in the app (B858), which checks the signature with
 * main's `verifyIndexSignature`, the function this file checks with too.
 *
 * Only Node's own `crypto` is used.
 *
 * @packageDocumentation
 */

import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
  sign,
} from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { verifyIndexSignature } from '../../../app/src/main/platform/plugin-packages.ts';
import { PLUGINS_DIR, PUBLIC_KEY_FILE, SIGNATURE_FILE } from './format.ts';
import { buildIndex, INDEX_PATH, indexBytes, readCatalogue, readRepository } from './index.ts';

/** The name of the community repository's secret that holds the private key. */
export const SIGNING_KEY_SECRET = 'MSM_CATALOGUE_SIGNING_KEY';

/** The signature file's path in the repository. */
export const SIGNATURE_PATH = `${PLUGINS_DIR}/${SIGNATURE_FILE}`;

/** The public key file's path in the repository. */
export const PUBLIC_KEY_PATH = `${PLUGINS_DIR}/${PUBLIC_KEY_FILE}`;

/** The DER prefix of an Ed25519 SubjectPublicKeyInfo; the 32 key bytes follow it. */
const SPKI_PREFIX_BYTES = 12;

/** A key or signature that cannot be used, with the reason. */
export class SigningError extends Error {
  /** @param message - What is wrong, in a sentence. */
  constructor(message: string) {
    super(message);
    this.name = 'SigningError';
  }
}

/** Reads the private key from its PEM text; refuses anything that is not an Ed25519 key. */
export function privateKeyFrom(pem: string): KeyObject {
  let key: KeyObject;
  try {
    key = createPrivateKey({ key: pem.trim(), format: 'pem' });
  } catch {
    throw new SigningError(`The signing key is not a PEM private key (${SIGNING_KEY_SECRET}).`);
  }
  if (key.asymmetricKeyType !== 'ed25519') {
    throw new SigningError(
      `The signing key is ${key.asymmetricKeyType ?? 'unknown'}, not Ed25519.`,
    );
  }
  return key;
}

/** The public key of a private key, as the base64 of its 32 raw bytes. */
export function publicKeyOf(pem: string): string {
  const spki = createPublicKey(privateKeyFrom(pem)).export({ format: 'der', type: 'spki' });
  return Buffer.from(spki.subarray(SPKI_PREFIX_BYTES)).toString('base64');
}

/** The 32 bytes of a public key written as base64 (the file's text, spaces around it allowed). */
export function publicKeyBytes(text: string): Uint8Array {
  const trimmed = text.trim();
  const bytes = /^[A-Za-z0-9+/]{43}=$/.test(trimmed) ? Buffer.from(trimmed, 'base64') : null;
  if (bytes === null || bytes.byteLength !== 32) {
    throw new SigningError(
      `The public key must be the base64 of 32 bytes (44 characters); it is ${JSON.stringify(trimmed.slice(0, 60))}.`,
    );
  }
  return new Uint8Array(bytes);
}

/** A new key pair: the private key as PKCS#8 PEM, the public key as base64 of its 32 bytes. */
export function generateSigningKeys(): { privateKey: string; publicKey: string } {
  const { privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  return { privateKey: pem, publicKey: publicKeyOf(pem) };
}

/**
 * Signs an index's exact bytes.
 *
 * @returns The signature file's text: the base64 of the 64-byte signature, 88 characters.
 */
export function signIndex(index: Uint8Array, privateKeyPem: string): string {
  return Buffer.from(sign(null, index, privateKeyFrom(privateKeyPem))).toString('base64');
}

/** Whether a signature file's text is a good signature of `index` by `publicKey` (main's check). */
export function verifyIndex(index: Uint8Array, signature: string, publicKey: Uint8Array): boolean {
  return verifyIndexSignature(index, signature, publicKey);
}

/** Why a repository's index cannot be trusted, or nothing. */
export interface IndexVerdict {
  ok: boolean;
  /** Plain sentences; empty when `ok`. */
  problems: string[];
}

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Checks a repository's index as the app will: the index is what the catalogue's files give
 * (byte for byte), the signature file is there and good for those bytes, and the public key in
 * `plugins/catalogue-key.pub` (or `publicKey` when given) is a key.
 */
export async function verifyRepository(
  root: string,
  options: { publicKey?: string } = {},
): Promise<IndexVerdict> {
  const problems: string[] = [];
  const files = await readRepository(root, PLUGINS_DIR);
  const index = files.get(INDEX_PATH);
  if (index === undefined) {
    return { ok: false, problems: [`There is no ${INDEX_PATH}.`] };
  }
  try {
    const wanted = indexBytes(buildIndex(readCatalogue(files)));
    if (Buffer.compare(Buffer.from(index), Buffer.from(wanted)) !== 0) {
      problems.push(
        `${INDEX_PATH} is not what the catalogue's files give; run the index command and sign it again.`,
      );
    }
  } catch (error) {
    problems.push((error as Error).message);
  }
  const keyText = options.publicKey ?? (await readText(join(root, PUBLIC_KEY_PATH)));
  let key: Uint8Array | null = null;
  if (keyText === null) problems.push(`There is no ${PUBLIC_KEY_PATH}.`);
  else {
    try {
      key = publicKeyBytes(keyText);
    } catch (error) {
      problems.push((error as Error).message);
    }
  }
  const signature = files.get(SIGNATURE_PATH);
  if (signature === undefined) {
    problems.push(`${INDEX_PATH} is not signed: there is no ${SIGNATURE_PATH}.`);
  } else if (key !== null && !verifyIndex(index, Buffer.from(signature).toString('utf8'), key)) {
    problems.push(
      `${SIGNATURE_PATH} is not a good signature of ${INDEX_PATH} by the catalogue's key.`,
    );
  }
  return { ok: problems.length === 0, problems };
}

/**
 * Signs the repository's index with the private key and writes `plugins/index.json.sig`. The
 * index must already be up to date, and the key must be the one whose public half is in
 * `plugins/catalogue-key.pub`, so a wrong secret is caught before anything is written.
 */
export async function signRepository(root: string, privateKeyPem: string): Promise<string> {
  const files = await readRepository(root, PLUGINS_DIR);
  const index = files.get(INDEX_PATH);
  if (index === undefined) throw new SigningError(`There is no ${INDEX_PATH} to sign.`);
  const wanted = indexBytes(buildIndex(readCatalogue(files)));
  if (Buffer.compare(Buffer.from(index), Buffer.from(wanted)) !== 0) {
    throw new SigningError(`${INDEX_PATH} is out of date; run the index command first.`);
  }
  const keyText = await readText(join(root, PUBLIC_KEY_PATH));
  if (keyText === null) throw new SigningError(`There is no ${PUBLIC_KEY_PATH}.`);
  if (publicKeyOf(privateKeyPem) !== Buffer.from(publicKeyBytes(keyText)).toString('base64')) {
    throw new SigningError(
      `The signing key is not the one whose public key is in ${PUBLIC_KEY_PATH}; check the secret ${SIGNING_KEY_SECRET}.`,
    );
  }
  const signature = signIndex(index, privateKeyPem);
  await writeFile(join(root, SIGNATURE_PATH), signature);
  return signature;
}
