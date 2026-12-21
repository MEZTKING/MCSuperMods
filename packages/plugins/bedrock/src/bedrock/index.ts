/**
 * The Bedrock lowering of `@msm/plugin-bedrock`'s kinds (ADR 0160 D4, B1433), a lazy chunk: it
 * passes each element's data to the add-on's assembler as the exporter reads it, and checks
 * nothing the assembler checks itself (paths, identifiers, the shared lists, the element an
 * extras element adds to), so the card, the report and the files say one thing.
 *
 * - A Bedrock file of your own gives one file, `{ pack, path, contents: { text } }`, its text as
 *   written. A pack that is neither of the two is left out here, since the assembler can place
 *   no file in it.
 * - Bedrock extras give one file whose JSON is `{ for, file, merge }`, with `append` when the
 *   element holds lines for a function (B1446; its path is never written): the assembler finds
 *   the element `for` names, merges `merge` into its `file` (or adds the lines at the end of its
 *   function) and names what it cannot.
 */
import type {
  BedrockLowerContext,
  BedrockLowering,
  BedrockPack,
  Element,
  Json,
  JsonObject,
} from '@msm/plugin-api';

/** The kind id, written out rather than imported, so this lazy chunk shares no chunk with the
 * plugin's first-paint index. */
const BEDROCK_FILE_KIND = 'msm:bedrock_file';

/** The place an extras element's data travels under; the assembler never writes it. */
export const EXTRAS_PATH = 'extras.json';

const record = (value: Json | undefined): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};

const text = (value: Json | undefined): string => (typeof value === 'string' ? value : '');

/** Which pack an extras element's file is in: a mob's look is the resource pack's. */
export function extrasPack(file: string): BedrockPack {
  return file === 'client_entity' ? 'resources' : 'behaviour';
}

/**
 * One element's part of the add-on.
 *
 * @param element - A Bedrock file of your own or a Bedrock extras element.
 * @param _context - Unused: the assembler holds the facts these are checked against.
 */
export function lowerBedrock(element: Element, _context: BedrockLowerContext): BedrockLowering {
  const data = record(element.data);
  if (element.kind === BEDROCK_FILE_KIND) {
    const pack = data.pack;
    if (pack !== 'behaviour' && pack !== 'resources') {
      return {
        files: [],
        entries: [],
        leftOut: [
          {
            element: { id: element.id, kind: element.kind },
            reason: 'not-checked',
            words: 'It says neither the behaviour pack nor the resource pack.',
            at: '/pack',
          },
        ],
      };
    }
    return {
      files: [{ pack, path: text(data.path), contents: { text: text(data.text) } }],
      entries: [],
      leftOut: [],
    };
  }
  const file = text(data.file);
  const json: JsonObject = { file, for: text(data.for), merge: data.merge ?? null };
  if (data.append !== undefined) json.append = data.append;
  return {
    files: [{ pack: extrasPack(file), path: EXTRAS_PATH, contents: { json } }],
    entries: [],
    leftOut: [],
  };
}
