/**
 * A Bedrock pack's files read whole (ADR 0160 D4 as found, BPQ4 and BPQ5): a behaviour or
 * resource pack file a Bedrock project brings in as a Bedrock file of your own is its whole
 * text, so it goes back out byte for byte; a file that is not text (a structure, by the facts'
 * `behaviourFiles.binary`) goes by the kept route. Every file a behaviour pack holds is text
 * but its structures and its icon (BPQ4). Pure.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts } from '@msm/plugin-api';
import { fileEnding } from './layout';

/**
 * Whether a file of a pack is not text, by its ending: the facts' binary endings (a structure),
 * or the structure's ending when the facts have no list.
 *
 * @param path - Its path in the pack.
 */
export function isBedrockBinaryFile(path: string, facts: BedrockAddonFacts): boolean {
  const ending = fileEnding(path);
  const binary = facts.behaviourFiles?.binary ?? [facts.paths.extensions.structure];
  return ending !== '' && binary.includes(ending);
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const encoder = new TextEncoder();

/**
 * A file's whole text, when its bytes are UTF-8 that encode back to the same bytes (a byte
 * order mark kept), so the text written out again is the file as it came; `null` otherwise.
 */
export function bedrockFileText(bytes: Uint8Array): string | null {
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    return null;
  }
  const again = encoder.encode(text);
  if (again.byteLength !== bytes.byteLength) return null;
  for (let index = 0; index < again.byteLength; index += 1) {
    if (again[index] !== bytes[index]) return null;
  }
  return text;
}
