/**
 * One element's Bedrock answer for the On Bedrock tab (ADR 0155 D12; B1311 for B1313): the whole
 * project goes through the assembler, so the element's references to the project's other things
 * resolve as they will on export, and only what the element writes comes back. Nothing is
 * written to disk.
 *
 * Two things keep it quick enough to follow an edit: the add-on is laid out as two folders (no
 * zip is made), and only the element's own structures go through the structure writer (the
 * others get empty bytes, which nothing reads).
 *
 * @packageDocumentation
 */

import type {
  BedrockAddonInput,
  BedrockAddonResult,
  BedrockElementRef,
} from '@msm/exporters/bedrock-addon';
import type { BedrockPack, BedrockStructureJob } from '@msm/plugin-api';
import {
  BEDROCK_EXPORT_PREVIEW_MAX_BYTES,
  type BedrockExportPreviewAnswer,
  type BedrockExportPreviewFile,
} from '../../shared/bedrock-export';

/** The project name the preview builds under: it names only the folders, which are not shown. */
export const PREVIEW_PROJECT_NAME = 'Preview';

/** Endings of the files the preview sends as text. */
const TEXT_ENDINGS = ['.json', '.lang', '.mcfunction', '.txt', '.material'];

const sameElement = (a: BedrockElementRef, b: BedrockElementRef): boolean =>
  a.id === b.id && a.kind === b.kind;

/**
 * The preview's input: the same project laid out as folders, its other elements' structures not
 * written.
 */
export function previewInput(
  input: BedrockAddonInput,
  element: BedrockElementRef,
): BedrockAddonInput {
  const own = new Set<Int32Array>();
  for (const item of input.elements) {
    if (!sameElement(item.element, element)) continue;
    for (const file of item.lowering?.files ?? []) {
      if ('structure' in file.contents) own.add(file.contents.structure.blocks);
    }
  }
  const write = input.writeMcstructure;
  return {
    ...input,
    projectName: PREVIEW_PROJECT_NAME,
    output: 'folders',
    // The structures part passes the job's own `blocks` on (it changes only the palette).
    writeMcstructure: (job: BedrockStructureJob) =>
      own.has(job.blocks) ? write(job) : new Uint8Array(0),
  };
}

/** The pack folder of a file the folders layout wrote, and its path inside the pack. */
function packOf(path: string): { pack: BedrockPack; inner: string } | null {
  const slash = path.indexOf('/');
  if (slash < 0) return null;
  const folder = path.slice(0, slash);
  const inner = path.slice(slash + 1);
  if (folder === `${PREVIEW_PROJECT_NAME} behaviour`) return { pack: 'behaviour', inner };
  if (folder === `${PREVIEW_PROJECT_NAME} resources`) return { pack: 'resources', inner };
  return null;
}

/** The element's part of a preview build. */
export function previewAnswer(
  result: BedrockAddonResult,
  element: BedrockElementRef,
): Extract<BedrockExportPreviewAnswer, { ok: true }> {
  const bytesOf = new Map<string, Uint8Array>();
  for (const file of result.files) {
    const at = packOf(file.path);
    if (at !== null) bytesOf.set(`${at.pack}|${at.inner}`, file.bytes);
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let room = BEDROCK_EXPORT_PREVIEW_MAX_BYTES;
  const files: BedrockExportPreviewFile[] = [];
  for (const origin of result.origins) {
    if (!('element' in origin.from) || !sameElement(origin.from.element, element)) continue;
    const bytes = bytesOf.get(`${origin.pack}|${origin.path}`);
    if (bytes === undefined) continue;
    const { pack, path } = origin;
    if (bytes.byteLength > room) {
      files.push({ pack, path, size: bytes.byteLength });
      continue;
    }
    room -= bytes.byteLength;
    if (TEXT_ENDINGS.some((ending) => path.endsWith(ending))) {
      try {
        files.push({ pack, path, text: decoder.decode(bytes) });
        continue;
      } catch {
        // Not UTF-8: sent as bytes.
      }
    }
    // A copy of its own, so only these bytes cross to the window.
    files.push({ pack, path, bytes: bytes.slice() });
  }
  return {
    ok: true,
    element:
      result.plan.elements.find((item) => item.id === element.id && item.kind === element.kind) ??
      null,
    files,
    leftOut: result.plan.leftOut.filter((line) => sameElement(line.element, element)),
  };
}
