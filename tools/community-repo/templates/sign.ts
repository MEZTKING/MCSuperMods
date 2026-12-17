/**
 * Signing the template catalogue's index (ADR 0161 D2, the plan's D-d): `templates/index.json.sig`
 * is the base64 of the raw Ed25519 signature over the exact bytes of `templates/index.json`, made
 * with the **same** key as the plugins' index (the secret `MSM_CATALOGUE_SIGNING_KEY`) and checked
 * against the **same** public key file, `plugins/catalogue-key.pub`. Every key and signature
 * helper is the plugins' own (`../plugins/sign.ts`), unchanged; only the paths differ.
 *
 * @packageDocumentation
 */

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  PUBLIC_KEY_PATH,
  publicKeyBytes,
  publicKeyOf,
  SIGNING_KEY_SECRET,
  SigningError,
  signIndex,
  verifyIndex,
} from '../plugins/sign.ts';
import { TEMPLATE_INDEX_SIGNATURE_FILE, TEMPLATES_DIR } from './format.ts';
import {
  readRepository,
  TEMPLATE_INDEX_PATH,
  type TemplateIndexOptions,
  templateIndexBytes,
  templateIndexOf,
} from './index.ts';

export { PUBLIC_KEY_PATH, SIGNING_KEY_SECRET, SigningError };

/** The templates' signature file's path in the repository. */
export const TEMPLATE_SIGNATURE_PATH = `${TEMPLATES_DIR}/${TEMPLATE_INDEX_SIGNATURE_FILE}`;

/** Why a repository's template index cannot be trusted, or nothing. */
export interface TemplateIndexVerdict {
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

/** The index the repository's files give, or the reason they give none. */
async function wantedIndex(
  root: string,
  options: TemplateIndexOptions,
): Promise<{
  files: Map<string, Uint8Array>;
  wanted: Uint8Array | null;
  problem: string | null;
}> {
  const files = await readRepository(root, TEMPLATES_DIR);
  try {
    return {
      files,
      wanted: templateIndexBytes((await templateIndexOf(files, options)).index),
      problem: null,
    };
  } catch (error) {
    return { files, wanted: null, problem: (error as Error).message };
  }
}

/**
 * Checks the repository's template index as the app will: it is what the catalogue's files give
 * (byte for byte), it is signed, and the signature is good for those bytes by the public key in
 * `plugins/catalogue-key.pub` (or `publicKey` when given).
 */
export async function verifyTemplateRepository(
  root: string,
  options: { publicKey?: string } & TemplateIndexOptions = {},
): Promise<TemplateIndexVerdict> {
  const problems: string[] = [];
  const { files, wanted, problem } = await wantedIndex(root, options);
  const index = files.get(TEMPLATE_INDEX_PATH);
  if (index === undefined) return { ok: false, problems: [`There is no ${TEMPLATE_INDEX_PATH}.`] };
  if (problem !== null) problems.push(problem);
  else if (wanted !== null && Buffer.compare(Buffer.from(index), Buffer.from(wanted)) !== 0) {
    problems.push(
      `${TEMPLATE_INDEX_PATH} is not what the catalogue's files give; run the index command and sign it again.`,
    );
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
  const signature = await readText(join(root, TEMPLATE_SIGNATURE_PATH));
  if (signature === null) {
    problems.push(`${TEMPLATE_INDEX_PATH} is not signed: there is no ${TEMPLATE_SIGNATURE_PATH}.`);
  } else if (key !== null && !verifyIndex(index, signature, key)) {
    problems.push(
      `${TEMPLATE_SIGNATURE_PATH} is not a good signature of ${TEMPLATE_INDEX_PATH} by the catalogue's key.`,
    );
  }
  return { ok: problems.length === 0, problems };
}

/**
 * Signs the repository's template index and writes `templates/index.json.sig`. The index must
 * be up to date, and the key must be the one whose public half is in `plugins/catalogue-key.pub`,
 * so a wrong secret is caught before anything is written.
 */
export async function signTemplateRepository(
  root: string,
  privateKeyPem: string,
  options: TemplateIndexOptions = {},
): Promise<string> {
  const { files, wanted, problem } = await wantedIndex(root, options);
  const index = files.get(TEMPLATE_INDEX_PATH);
  if (index === undefined) throw new SigningError(`There is no ${TEMPLATE_INDEX_PATH} to sign.`);
  if (problem !== null) throw new SigningError(problem);
  if (wanted === null || Buffer.compare(Buffer.from(index), Buffer.from(wanted)) !== 0) {
    throw new SigningError(`${TEMPLATE_INDEX_PATH} is out of date; run the index command first.`);
  }
  const keyText = await readText(join(root, PUBLIC_KEY_PATH));
  if (keyText === null) throw new SigningError(`There is no ${PUBLIC_KEY_PATH}.`);
  if (publicKeyOf(privateKeyPem) !== Buffer.from(publicKeyBytes(keyText)).toString('base64')) {
    throw new SigningError(
      `The signing key is not the one whose public key is in ${PUBLIC_KEY_PATH}; check the secret ${SIGNING_KEY_SECRET}.`,
    );
  }
  const signature = signIndex(index, privateKeyPem);
  await writeFile(join(root, TEMPLATE_SIGNATURE_PATH), signature);
  return signature;
}
