/**
 * Unpacks the data modules the renderer build packs (B1451; `app/packed-data.ts` lists them and
 * writes each as a module that calls {@link unpackJson} when it is evaluated). Synchronous, so a
 * packed module's exports are ready when its importers run, as before the packing.
 *
 * @packageDocumentation
 */
import { inflateSync, strFromU8 } from 'fflate';

declare global {
  /**
   * `true` only in a `MSM_PACK=timing` build (`electron.vite.config.ts`'s `define`, B1491): each
   * unpacking is then recorded as an `msm:unpack` performance measure (its `detail` the packed and
   * unpacked lengths). Every other build replaces
   * it with `false`, so the minifier drops the measures.
   */
  var __msmPackTiming: boolean | undefined;
}

/** The text `base64` holds deflated (raw deflate), as `packText` in `app/packed-data.ts` wrote it. */
export function unpackText(base64: string): string {
  const start = globalThis.__msmPackTiming === true ? performance.now() : 0;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const text = strFromU8(inflateSync(bytes));
  if (globalThis.__msmPackTiming === true) {
    performance.measure('msm:unpack', {
      start,
      end: performance.now(),
      detail: { packed: base64.length, text: text.length },
    });
  }
  return text;
}

/** The JSON value `base64` holds deflated. */
export function unpackJson(base64: string): unknown {
  return JSON.parse(unpackText(base64));
}
