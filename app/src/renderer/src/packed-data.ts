/**
 * Unpacks the data modules the renderer build packs (B1451; `app/packed-data.ts` lists them and
 * writes each as a module that calls {@link unpackJson} when it is evaluated). Synchronous, so a
 * packed module's exports are ready when its importers run, as before the packing.
 *
 * @packageDocumentation
 */
import { inflateSync, strFromU8 } from 'fflate';

/** The text `base64` holds deflated (raw deflate), as `packText` in `app/packed-data.ts` wrote it. */
export function unpackText(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return strFromU8(inflateSync(bytes));
}

/** The JSON value `base64` holds deflated. */
export function unpackJson(base64: string): unknown {
  return JSON.parse(unpackText(base64));
}
