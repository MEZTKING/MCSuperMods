/**
 * Every block of the library's examples and starters (the `examples/` mirror) through the Bedrock
 * lowering on its project's target: each is classified as going whole, going with changes or
 * left out, and none throws (ADR 0155 D6, B1305's exit criteria).
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element } from '@msm/plugin-api';
import { defaultTargetId } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { lowerBlock } from '../src/bedrock/blocks';
import { addonFacts, contextFor } from './bedrock-support';

const EXAMPLES = fileURLToPath(new URL('../../../../examples/', import.meta.url));

/** Every folder under `root` that holds an `msm.project.json`. */
async function projectFolders(root: string): Promise<string[]> {
  const out: string[] = [];
  const entries = await readdir(root, { withFileTypes: true });
  if (entries.some((entry) => entry.isFile() && entry.name === 'msm.project.json')) out.push(root);
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name !== 'content' && entry.name !== 'assets') {
      out.push(...(await projectFolders(join(root, entry.name))));
    }
  }
  return out;
}

/** Every element file under a project's `content/`. */
async function elementsOf(folder: string): Promise<Element[]> {
  const files = await readdir(join(folder, 'content'), { recursive: true, withFileTypes: true });
  const out: Element[] = [];
  for (const file of files) {
    if (!file.isFile() || !file.name.endsWith('.json')) continue;
    out.push(JSON.parse(await readFile(join(file.parentPath, file.name), 'utf8')) as Element);
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** What became of the library's blocks. */
interface Classified {
  blocks: number;
  goes: number;
  goesWithChanges: number;
  leftOut: number;
  /** Whole blocks left out, by reason. */
  leftOutReasons: Record<string, number>;
  /** Parts named, by part. */
  parts: Record<string, number>;
}

/** Classifies every library block. */
async function classifyLibraryBlocks(): Promise<Classified> {
  const out: Classified = {
    blocks: 0,
    goes: 0,
    goesWithChanges: 0,
    leftOut: 0,
    leftOutReasons: {},
    parts: {},
  };
  for (const folder of await projectFolders(EXAMPLES)) {
    const project = JSON.parse(await readFile(join(folder, 'msm.project.json'), 'utf8')) as {
      targets: string[];
    };
    const targetId = project.targets[0] ?? defaultTargetId;
    const facts = await addonFacts(targetId);
    const elements = await elementsOf(folder);
    for (const block of elements.filter((one) => one.kind === 'msm:block')) {
      out.blocks++;
      const lowering = lowerBlock(block, contextFor(facts, elements, block.id, targetId));
      const whole = lowering.leftOut.find((one) => one.part === undefined);
      if (whole !== undefined) {
        out.leftOut++;
        out.leftOutReasons[whole.reason] = (out.leftOutReasons[whole.reason] ?? 0) + 1;
      } else if (lowering.leftOut.length > 0) {
        out.goesWithChanges++;
        for (const one of lowering.leftOut) {
          const part = one.part ?? '';
          out.parts[part] = (out.parts[part] ?? 0) + 1;
        }
      } else {
        out.goes++;
      }
    }
  }
  return out;
}

describe("the library's blocks on Bedrock (B1305)", () => {
  it('classifies every block of the examples, none throwing', async () => {
    const classified = await classifyLibraryBlocks();
    expect(classified.blocks).toBeGreaterThan(0);
    expect(classified.goes + classified.goesWithChanges + classified.leftOut).toBe(
      classified.blocks,
    );
    // Every library block that goes names a sound type, which waits for Bedrock's names (EL16,
    // B1330), so none goes whole yet; each that goes names what changes.
    expect(classified.goesWithChanges).toBeGreaterThan(0);
  });
});
